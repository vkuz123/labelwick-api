import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { SHIPMENT, startApp } from "./helpers.ts";

describe("shipments and rates", () => {
  let app: Awaited<ReturnType<typeof startApp>>;
  before(async () => { app = await startApp(); });
  after(() => app.close());

  it("rejects a request without a key", async () => {
    const res = await app.call("GET", "/shipments", undefined, { authorization: "" });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, "missing_api_key");
  });

  it("requires a postal code", async () => {
    const res = await app.call("POST", "/shipments", { ...SHIPMENT, to_address: { ...SHIPMENT.to_address, postal_code: "" } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.param, "to_address.postal_code");
  });

  it("quotes rates cheapest first", async () => {
    const shipment = await app.call("POST", "/shipments", SHIPMENT);
    const res = await app.call("POST", "/rates", { shipment: shipment.body.id });
    assert.equal(res.status, 200);
    const amounts = res.body.data.map((r: { amount: number }) => r.amount);
    assert.deepEqual(amounts, [...amounts].sort((a, b) => a - b));
    assert.equal(typeof res.body.data[0].delivery_days, "number");
  });

  it("rejects an unknown API version", async () => {
    const res = await app.call("GET", "/shipments", undefined, { "labelwick-version": "2024-01-01" });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "version_invalid");
  });
});
