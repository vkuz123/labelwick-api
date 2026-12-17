import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { buyLabel, startApp } from "./helpers.ts";

describe("labels", () => {
  let app: Awaited<ReturnType<typeof startApp>>;
  before(async () => { app = await startApp(); });
  after(() => app.close());

  it("buys a label from a rate", async () => {
    const label = await buyLabel(app.call);
    assert.match(label.id, /^lbl_/);
    assert.equal(label.status, "purchased");
    assert.equal(label.refund, null);
    assert.equal(label.first_scan_at, undefined);
  });

  it("voids a label and issues the refund at once", async () => {
    const label = await buyLabel(app.call);
    const res = await app.call("POST", `/labels/${label.id}/void`);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "voided");
    assert.equal(res.body.refund.status, "issued");
  });

  it("refuses to void a label twice", async () => {
    const label = await buyLabel(app.call);
    await app.call("POST", `/labels/${label.id}/void`);
    const again = await app.call("POST", `/labels/${label.id}/void`);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "label_already_voided");
  });

  it("refuses to void a scanned parcel", async () => {
    const label = await buyLabel(app.call, "test_scanned");
    const res = await app.call("POST", `/labels/${label.id}/void`);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "label_in_transit");
  });
});
