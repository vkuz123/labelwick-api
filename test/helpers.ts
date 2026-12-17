/**
 * Test helpers: start the app on an ephemeral port and call it with a test key.
 * Each call uses a fresh key, so tests never share a rate-limit bucket.
 */
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app.ts";

export const KEY = "lw_test_9fK2xR7mQp4LtV8nWc3s";

export async function startApp() {
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { authorization: `Bearer lw_test_${randomBytes(12).toString("hex")}`, "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, body: await res.json() as any };
  };
  return { call, close: () => new Promise((resolve) => server.close(resolve)) };
}

export const SHIPMENT = {
  from_address: { name: "Northwind Ceramics", street1: "417 Montgomery St", city: "San Francisco", state: "CA", postal_code: "94104", country: "US" },
  to_address: { name: "Dana Whitfield", street1: "88 Elm Ave", city: "Portland", state: "OR", postal_code: "97205", country: "US" },
  parcel: { length: 10, width: 8, height: 4, weight: 32 },
};

/** Buys a test label and returns it. */
export async function buyLabel(call: Awaited<ReturnType<typeof startApp>>["call"], reference?: string) {
  const shipment = await call("POST", "/shipments", SHIPMENT);
  const rates = await call("POST", "/rates", { shipment: shipment.body.id, carriers: ["usps"] });
  const label = await call("POST", "/labels", { rate: rates.body.data[0].id, reference });
  return label.body;
}
