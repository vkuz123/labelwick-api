import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { confirmPendingVoids } from "../src/jobs/void-confirmation.ts";
import { outbox, endpoints } from "../src/webhooks/events.ts";
import { buyLabel, startApp } from "./helpers.ts";

describe("labels", () => {
  let app: Awaited<ReturnType<typeof startApp>>;
  before(async () => {
    app = await startApp();
    endpoints.push({ id: "whk_test", url: "https://example.com/hooks", secret: "whsec_test", events: ["label.voided", "label.void_rejected"] });
  });
  after(() => app.close());

  it("buys a label from a rate", async () => {
    const label = await buyLabel(app.call);
    assert.match(label.id, /^lbl_/);
    assert.equal(label.status, "purchased");
    assert.equal(label.refund, null);
    assert.equal(label.first_scan_at, undefined);
  });

  it("accepts a void with 202 and a pending refund", async () => {
    const label = await buyLabel(app.call);
    const res = await app.call("POST", `/labels/${label.id}/void`);
    assert.equal(res.status, 202);
    assert.equal(res.body.status, "void_pending");
    assert.equal(res.body.refund.status, "pending");
    assert.equal(res.body.void_ref, undefined);
  });

  it("keeps 200 for API versions before 2026-12-01, with the same pending body", async () => {
    const label = await buyLabel(app.call);
    const res = await app.call("POST", `/labels/${label.id}/void`, undefined, { "labelwick-version": "2026-09-01" });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "void_pending");
  });

  it("issues the refund and sends label.voided when the carrier confirms", async () => {
    const label = await buyLabel(app.call);
    await app.call("POST", `/labels/${label.id}/void`);
    await confirmPendingVoids("test");
    const after = await app.call("GET", `/labels/${label.id}`);
    assert.equal(after.body.status, "voided");
    assert.equal(after.body.refund.status, "issued");
    assert.ok(outbox.some((o) => o.event.type === "label.voided" && (o.event.data.object as { id: string }).id === label.id));
  });

  it("sends label.void_rejected when the carrier rejects the void", async () => {
    const label = await buyLabel(app.call, "test_void_rejected");
    await app.call("POST", `/labels/${label.id}/void`);
    await confirmPendingVoids("test");
    const after = await app.call("GET", `/labels/${label.id}`);
    assert.equal(after.body.status, "purchased");
    assert.equal(after.body.refund, null);
    assert.ok(outbox.some((o) => o.event.type === "label.void_rejected"));
  });

  it("refuses to void a label twice, also while the first void is pending", async () => {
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
