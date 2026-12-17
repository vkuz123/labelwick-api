/**
 * Feature flags, read once at start-up from the environment. Every flag defaults to off.
 */
export const flags = {
  /**
   * Doubles test-mode rate limits. Stays off until the sandbox capacity review signs off (OPS-412);
   * ops switch it on per region with LW_TEST_LIMITS_V2=1.
   */
  testLimitsV2: process.env.LW_TEST_LIMITS_V2 === "1",
} as const;
