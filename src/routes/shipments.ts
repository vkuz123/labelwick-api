/**
 * /v1/shipments: create, retrieve and list shipments.
 */
import { Router } from "express";
import { ApiError, missingParameter, notFound } from "../lib/errors.ts";
import { newId, storeFor, type Address, type Shipment } from "../lib/store.ts";
import { requirePermission } from "../middleware/auth.ts";

export const MAX_WEIGHT_OZ = 2400;

function checkAddress(value: unknown, param: string): Address {
  const a = value as Partial<Address> | undefined;
  if (!a) throw missingParameter(param);
  for (const field of ["street1", "city", "postal_code", "country"] as const) {
    if (!a[field]) throw missingParameter(`${param}.${field}`);
  }
  if ((a.country === "US" || a.country === "CA") && !a.state) throw missingParameter(`${param}.state`);
  return a as Address;
}

export const shipments = Router();

shipments.post("/", requirePermission("shipments:write"), (req, res) => {
  const body = req.body ?? {};
  const from_address = checkAddress(body.from_address, "from_address");
  const to_address = checkAddress(body.to_address, "to_address");
  const parcel = body.parcel;
  if (!parcel?.weight) throw missingParameter("parcel.weight");
  if (parcel.weight > MAX_WEIGHT_OZ) {
    throw new ApiError(400, "invalid_request", "parcel_too_heavy", "The parcel weighs more than 2,400 ounces.", "parcel.weight");
  }
  if (from_address.country !== to_address.country && !body.customs) {
    throw new ApiError(422, "invalid_request", "customs_required", "International shipments need a customs declaration.", "customs");
  }
  const shipment: Shipment = {
    id: newId("shp"), object: "shipment", status: "created", from_address, to_address, parcel,
    customs: body.customs ?? null, created_at: new Date().toISOString(),
  };
  storeFor(req.ctx.mode).shipments.put(shipment);
  res.status(201).json(shipment);
});

shipments.get("/:id", (req, res) => {
  const shipment = storeFor(req.ctx.mode).shipments.get(req.params.id);
  if (!shipment) throw notFound("shipment_not_found", "shipment");
  res.json(shipment);
});

shipments.get("/", (req, res) => {
  res.json({ object: "list", data: storeFor(req.ctx.mode).shipments.list().slice(0, 100) });
});
