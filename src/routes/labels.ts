/**
 * /v1/labels: buy, retrieve, list and void labels.
 *
 * Void: carriers settle voids in batches, so a void request is accepted, not final. The label moves to
 * "void_pending" with a pending refund; src/jobs/void-confirmation.ts credits the balance and emits
 * label.voided when the carrier confirms, or emits label.void_rejected. From API version 2026-12-01 the
 * request answers 202 Accepted; older versions keep 200 OK with the same body.
 */
import { Router } from "express";
import { carrierFor, VOID_WINDOW_DAYS, type CarrierCode } from "../carriers/index.ts";
import { ApiError, missingParameter, notFound } from "../lib/errors.ts";
import { newId, storeFor, type Label } from "../lib/store.ts";
import { requirePermission } from "../middleware/auth.ts";
import { ASYNC_VOID_VERSION, atLeast } from "../lib/version.ts";
import { emit } from "../webhooks/events.ts";

const FORMATS = ["pdf_4x6", "pdf_letter", "png_4x6", "zpl_4x6"];
const DAY_MS = 24 * 60 * 60 * 1000;

/** Public shape: internal fields never leave the service. */
export const serialize = ({ first_scan_at: _scan, void_ref: _ref, ...label }: Label) => label;

export const labels = Router();

labels.post("/", requirePermission("labels:write"), async (req, res) => {
  const store = storeFor(req.ctx.mode);
  if (!req.body?.rate) throw missingParameter("rate");
  const rate = store.rates.get(req.body.rate);
  if (!rate) throw notFound("rate_not_found", "rate");
  if (Date.parse(rate.expires_at) < Date.now()) {
    throw new ApiError(400, "invalid_request", "rate_expired", "This rate is older than 24 hours. Request new rates.", "rate");
  }
  const label_format = req.body.label_format ?? "pdf_4x6";
  if (!FORMATS.includes(label_format)) {
    throw new ApiError(400, "invalid_request", "label_format_invalid", `label_format must be one of ${FORMATS.join(", ")}.`, "label_format");
  }
  if (store.balance < rate.amount) {
    throw new ApiError(402, "balance", "insufficient_balance", "Your balance does not cover this postage.");
  }
  const shipment = store.shipments.get(rate.shipment)!;
  const bought = await carrierFor(rate.carrier as CarrierCode, req.ctx.mode)
    .buy(rate.service, shipment.from_address, shipment.to_address, shipment.parcel, label_format, req.body.reference ?? null);
  store.balance -= rate.amount;
  shipment.status = "labelled";
  const id = newId("lbl");
  const label = store.labels.put({
    id, object: "label", shipment: shipment.id, rate: rate.id, carrier: rate.carrier, service: rate.service,
    tracking_number: bought.tracking_number, label_url: `https://files.labelwick.com/labels/${id}.${label_format.split("_")[0]}`,
    label_format, status: "purchased", refund: null, reference: req.body.reference ?? null, created_at: new Date().toISOString(),
  });
  emit("label.purchased", serialize(label));
  res.status(201).json(serialize(label));
});

labels.get("/:id", requirePermission("labels:read"), (req, res) => {
  const label = storeFor(req.ctx.mode).labels.get(String(req.params.id));
  if (!label) throw notFound("label_not_found", "label");
  res.json(serialize(label));
});

labels.get("/", requirePermission("labels:read"), (req, res) => {
  const tracking = req.query.tracking_number;
  const rows = storeFor(req.ctx.mode).labels.list().filter((l) => !tracking || l.tracking_number === tracking);
  res.json({ object: "list", data: rows.slice(0, 100).map(serialize) });
});

// --- Void ---

labels.post("/:id/void", requirePermission("labels:write"), async (req, res) => {
  const store = storeFor(req.ctx.mode);
  const label = store.labels.get(String(req.params.id));
  if (!label) throw notFound("label_not_found", "label");
  if (label.status === "voided" || label.status === "void_pending") {
    throw new ApiError(409, "invalid_request", "label_already_voided", "This label was already voided.");
  }
  if (Date.now() - Date.parse(label.created_at) > VOID_WINDOW_DAYS * DAY_MS) {
    throw new ApiError(422, "invalid_request", "void_window_expired", `Labels can be voided for ${VOID_WINDOW_DAYS} days after purchase.`);
  }
  if (label.first_scan_at) {
    throw new ApiError(409, "invalid_request", "label_in_transit", "The carrier already scanned this parcel.");
  }

  const result = await carrierFor(label.carrier as CarrierCode, req.ctx.mode).requestVoid(label.tracking_number);
  if (!result.ok) {
    label.first_scan_at = new Date().toISOString();
    throw new ApiError(409, "invalid_request", "label_in_transit", "The carrier already scanned this parcel.");
  }

  // The refund is credited by the confirmation job, not here.
  const rate = store.rates.get(label.rate)!;
  label.status = "void_pending";
  label.void_ref = result.ref;
  label.refund = { status: "pending", amount: rate.amount, currency: rate.currency };
  res.status(atLeast(req.ctx.version, ASYNC_VOID_VERSION) ? 202 : 200).json(serialize(label));
});
