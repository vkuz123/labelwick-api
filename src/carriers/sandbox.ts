/**
 * Sandbox carrier used for every test-mode request. Deterministic prices and a sample label file.
 * A label bought with reference "test_scanned" gets a tracking number ending in 9, which simulates a scanned
 * parcel: voiding it fails.
 */
import type { Carrier } from "./index.ts";

const SAMPLE_LABEL = Buffer.from("%PDF-1.4\n% Labelwick sample label\n");

export const sandboxCarrier: Omit<Carrier, "code"> = {
  async quote(_from, _to, parcel) {
    const base = 600 + Math.ceil(parcel.weight / 16) * 215;
    return [
      { service: "ground", amount: base, delivery_days: 4, delivery_guaranteed: false },
      { service: "two_day", amount: Math.round(base * 2.1), delivery_days: 2, delivery_guaranteed: false },
      { service: "next_day_air", amount: Math.round(base * 4.6), delivery_days: 1, delivery_guaranteed: true },
    ];
  },
  async buy(_service, _from, _to, _parcel, _format, reference) {
    const digits = Array.from({ length: 21 }, () => Math.floor(Math.random() * 9)).join("");
    return { tracking_number: digits + (reference === "test_scanned" ? "9" : "0"), file: SAMPLE_LABEL };
  },
  async voidLabel(trackingNumber) {
    return trackingNumber.endsWith("9") ? { ok: false, reason: "scanned" } : { ok: true };
  },
};
