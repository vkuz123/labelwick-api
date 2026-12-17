/**
 * Per-key rate limits (token bucket). `rate` is requests per second, `burst` the bucket size.
 * POST /v1/rates costs 2 tokens because it fans out to several carriers.
 * Live burst is 100 so that a bulk label run does not hit 429 in its first second.
 */
import { flags } from "./flags.ts";

export const RATE_LIMITS = {
  live: { rate: 25, burst: 100 },
  test: flags.testLimitsV2 ? { rate: 20, burst: 40 } : { rate: 10, burst: 20 },
} as const;

export const ROUTE_COST: Record<string, number> = {
  "POST /v1/rates": 2,
};
