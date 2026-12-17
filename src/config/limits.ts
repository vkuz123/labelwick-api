/**
 * Per-key rate limits (token bucket). `rate` is requests per second, `burst` the bucket size.
 * POST /v1/rates costs 2 tokens because it fans out to several carriers.
 */
export const RATE_LIMITS = {
  live: { rate: 25, burst: 50 },
  test: { rate: 10, burst: 20 },
} as const;

export const ROUTE_COST: Record<string, number> = {
  "POST /v1/rates": 2,
};
