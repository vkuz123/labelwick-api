import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { RATE_LIMITS } from "../src/config/limits.ts";

describe("rate limits", () => {
  it("allows a live burst of 100", () => {
    assert.deepEqual(RATE_LIMITS.live, { rate: 25, burst: 100 });
  });

  it("keeps test-mode limits unchanged while LW_TEST_LIMITS_V2 is off", () => {
    assert.equal(process.env.LW_TEST_LIMITS_V2, undefined);
    assert.deepEqual(RATE_LIMITS.test, { rate: 10, burst: 20 });
  });
});
