/**
 * Carrier adapters. Each carrier implements the same interface; routes never call a carrier SDK directly.
 * In test mode every carrier code resolves to the sandbox adapter, which never leaves this process.
 */
import type { Address, Parcel } from "../lib/store.ts";
import { sandboxCarrier } from "./sandbox.ts";

export const CARRIERS = ["usps", "ups", "fedex", "dhl_express"] as const;
export type CarrierCode = (typeof CARRIERS)[number];

export interface CarrierQuote { service: string; amount: number; delivery_days: number; delivery_guaranteed: boolean }
export interface CarrierLabel { tracking_number: string; file: Buffer }

/** Result of asking the carrier to cancel a label. `ref` identifies the request in the carrier's void batch. */
export type VoidRequest = { ok: true; ref: string } | { ok: false; reason: "scanned" };

/** What the carrier decided about a void request. */
export type VoidDecision = "pending" | "confirmed" | "rejected";

export interface Carrier {
  code: CarrierCode;
  quote(from: Address, to: Address, parcel: Parcel): Promise<CarrierQuote[]>;
  buy(service: string, from: Address, to: Address, parcel: Parcel, format: string, reference: string | null): Promise<CarrierLabel>;
  /**
   * Asks the carrier to cancel the label. Carriers no longer confirm a void during the call: they settle
   * void requests in a batch, and the decision is read later with checkVoid().
   */
  requestVoid(trackingNumber: string): Promise<VoidRequest>;
  checkVoid(ref: string): Promise<VoidDecision>;
}

/** Live adapters are loaded from src/carriers/live/ in production builds. */
const live: Partial<Record<CarrierCode, Carrier>> = {};

export function carrierFor(code: CarrierCode, mode: "test" | "live"): Carrier {
  if (mode === "test") return { ...sandboxCarrier, code };
  const adapter = live[code];
  if (!adapter) throw new Error(`No live adapter registered for ${code}`);
  return adapter;
}

export function registerLiveCarrier(adapter: Carrier) {
  live[adapter.code] = adapter;
}

/** Days after purchase during which a label can still be voided. Same for every carrier today. */
export const VOID_WINDOW_DAYS = 28;

/**
 * How long each carrier takes to settle a void batch, in hours. The refund is issued when the carrier confirms.
 * A carrier can still reject the void if the parcel was scanned before the batch ran.
 */
export const VOID_CONFIRMATION_HOURS: Record<CarrierCode, number> = {
  usps: 24,
  ups: 24,
  fedex: 24,
  dhl_express: 72,
};
