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

/** Result of asking the carrier to cancel a label. */
export type VoidResult = { ok: true } | { ok: false; reason: "scanned" };

export interface Carrier {
  code: CarrierCode;
  quote(from: Address, to: Address, parcel: Parcel): Promise<CarrierQuote[]>;
  buy(service: string, from: Address, to: Address, parcel: Parcel, format: string, reference: string | null): Promise<CarrierLabel>;
  /** Cancels the label. The carrier answers during the call. */
  voidLabel(trackingNumber: string): Promise<VoidResult>;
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
