/**
 * Token-bucket rate limit per API key. Sets RateLimit-* headers on every response and
 * answers 429 with Retry-After when the bucket is empty.
 */
import type { NextFunction, Request, Response } from "express";
import { RATE_LIMITS, ROUTE_COST } from "../config/limits.ts";
import { ApiError } from "../lib/errors.ts";

const buckets = new Map<string, { tokens: number; at: number }>();

export function rateLimit(req: Request, res: Response, next: NextFunction) {
  const { rate, burst } = RATE_LIMITS[req.ctx.mode];
  const key = req.header("authorization")!;
  const now = Date.now() / 1000;
  const bucket = buckets.get(key) ?? { tokens: burst, at: now };
  bucket.tokens = Math.min(burst, bucket.tokens + (now - bucket.at) * rate);
  bucket.at = now;
  const cost = ROUTE_COST[`${req.method} ${req.baseUrl}${req.path}`.replace(/\/$/, "")] ?? 1;
  res.setHeader("RateLimit-Limit", String(rate));
  res.setHeader("RateLimit-Reset", "1");
  if (bucket.tokens < cost) {
    buckets.set(key, bucket);
    res.setHeader("RateLimit-Remaining", "0");
    res.setHeader("Retry-After", String(Math.ceil((cost - bucket.tokens) / rate)));
    throw new ApiError(429, "rate_limit", "rate_limited", "Too many requests. Wait for Retry-After seconds.");
  }
  bucket.tokens -= cost;
  buckets.set(key, bucket);
  res.setHeader("RateLimit-Remaining", String(Math.floor(bucket.tokens)));
  next();
}
