/**
 * /v1/rates: quote every enabled carrier for a shipment, cheapest first.
 * A carrier that does not answer within 5 seconds is left out and the response is marked partial.
 */
import { Router } from "express";
import { carrierFor, CARRIERS, type CarrierCode } from "../carriers/index.ts";
import { ApiError, missingParameter, notFound } from "../lib/errors.ts";
import { newId, storeFor, type Rate } from "../lib/store.ts";
import { requirePermission } from "../middleware/auth.ts";

const QUOTE_TIMEOUT_MS = 5_000;
const RATE_TTL_MS = 24 * 60 * 60 * 1000;

const withTimeout = <T>(work: Promise<T>) =>
  Promise.race([work, new Promise<null>((resolve) => setTimeout(() => resolve(null), QUOTE_TIMEOUT_MS))]);

export const rates = Router();

rates.post("/", requirePermission("shipments:write"), async (req, res) => {
  const store = storeFor(req.ctx.mode);
  if (!req.body?.shipment) throw missingParameter("shipment");
  const shipment = store.shipments.get(req.body.shipment);
  if (!shipment) throw notFound("shipment_not_found", "shipment");
  const wanted: CarrierCode[] = req.body.carriers ?? [...CARRIERS];
  const services: string[] | undefined = req.body.services;

  const answers = await Promise.all(wanted.map(async (code) => ({
    code,
    quotes: await withTimeout(carrierFor(code, req.ctx.mode).quote(shipment.from_address, shipment.to_address, shipment.parcel)),
  })));

  const expires_at = new Date(Date.now() + RATE_TTL_MS).toISOString();
  const data: Rate[] = answers.flatMap(({ code, quotes }) => (quotes ?? [])
    .filter((q) => !services || services.includes(q.service))
    .map((q) => store.rates.put({
      id: newId("rate"), object: "rate", shipment: shipment.id, carrier: code, service: q.service,
      amount: q.amount, currency: "usd", delivery_days: q.delivery_days, delivery_guaranteed: q.delivery_guaranteed, expires_at,
    })));
  if (!data.length) throw new ApiError(422, "invalid_request", "no_rates_available", "No enabled carrier serves this route.");

  if (answers.some((a) => a.quotes === null)) res.setHeader("Labelwick-Partial", "true");
  res.json({ object: "list", data: data.sort((a, b) => a.amount - b.amount) });
});

rates.get("/:id", (req, res) => {
  const rate = storeFor(req.ctx.mode).rates.get(req.params.id);
  if (!rate) throw notFound("rate_not_found", "rate");
  res.json(rate);
});
