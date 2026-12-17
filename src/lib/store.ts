/**
 * In-memory store, one per mode. Production runs on Postgres behind the same interface (src/lib/store.pg.ts,
 * not included in this repository); the routes and tests only use this interface.
 */
import { randomBytes } from "node:crypto";

export type Mode = "test" | "live";

export interface Address {
  name?: string; company?: string; street1: string; street2?: string;
  city: string; state?: string; postal_code: string; country: string; phone?: string;
}
export interface Parcel { length: number; width: number; height: number; weight: number }

export interface Shipment {
  id: string; object: "shipment"; status: "created" | "labelled" | "delivered";
  from_address: Address; to_address: Address; parcel: Parcel; customs: unknown | null; created_at: string;
}

export interface Rate {
  id: string; object: "rate"; shipment: string; carrier: string; service: string;
  amount: number; currency: string; delivery_days: number; delivery_guaranteed: boolean; expires_at: string;
}

export type LabelStatus = "purchased" | "void_pending" | "voided";
export interface Refund { status: "pending" | "issued"; amount: number; currency: string }

export interface Label {
  id: string; object: "label"; shipment: string; rate: string; carrier: string; service: string;
  tracking_number: string; label_url: string; label_format: string; status: LabelStatus;
  refund: Refund | null; reference: string | null; created_at: string;
  /** Internal: set by the tracking poller at the carrier's first scan. Never serialized. */
  first_scan_at?: string;
  /** Internal: the carrier's reference for a pending void request. Never serialized. */
  void_ref?: string;
}

export const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("base64url").slice(0, 10)}`;

class Collection<T extends { id: string }> {
  private rows = new Map<string, T>();
  get(id: string) { return this.rows.get(id); }
  put(row: T) { this.rows.set(row.id, row); return row; }
  list() { return [...this.rows.values()].reverse(); }
}

export class Store {
  shipments = new Collection<Shipment>();
  rates = new Collection<Rate>();
  labels = new Collection<Label>();
  balance = 100_000; // cents
}

const stores: Record<Mode, Store> = { test: new Store(), live: new Store() };
export const storeFor = (mode: Mode) => stores[mode];
export const resetStores = () => { stores.test = new Store(); stores.live = new Store(); };
