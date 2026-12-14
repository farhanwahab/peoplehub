import { NextResponse } from "next/server";
import {
  getClientIpFromHeaders,
  getClientIpFromRequest,
} from "@/lib/request-ip";

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

type Bucket = {
  count: number;
  resetAt: number;
};

const MAX_BUCKETS = 20_000;

// A process-local fixed-window limiter. It protects a single Node.js
// instance; deployments with multiple instances should back this with a
// shared store (for example Redis) or enforce limits at the edge.
const globalRateLimit = globalThis as unknown as {
  __peoplehubRateLimits?: Map<string, Bucket>;
};

const buckets =
  globalRateLimit.__peoplehubRateLimits ??
  (globalRateLimit.__peoplehubRateLimits = new Map<string, Bucket>());

function pruneExpired(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }

  // Keep memory bounded even under a flood of unique keys.
  if (buckets.size > MAX_BUCKETS) {
    const deleteCount = buckets.size - MAX_BUCKETS;

    let deleted = 0;

    for (const key of buckets.keys()) {
      buckets.delete(key);
      deleted += 1;

      if (deleted >= deleteCount) break;
    }
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const scopedKey = key.slice(0, 512);

  if (process.env.RATE_LIMIT_DISABLED === "true") {
    return {
      allowed: true,
      limit,
      remaining: limit,
      resetAt: now + windowMs,
      retryAfterSeconds: 0,
    };
  }

  if (buckets.size > MAX_BUCKETS) {
    pruneExpired(now);
  }

  const existing = buckets.get(scopedKey);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;

    buckets.set(scopedKey, { count: 1, resetAt });

    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      resetAt,
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAt: existing.resetAt,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      ),
    };
  }

  existing.count += 1;

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key.slice(0, 512));
}

export function rateLimitResponse(
  result: RateLimitResult,
  message = "Too many requests. Please try again later."
): NextResponse {
  return NextResponse.json(
    { success: false, message },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
      },
    }
  );
}

export function getRequestIp(request: Request): string {
  return getClientIpFromRequest(request);
}

export function getHeadersIp(headerStore: Headers): string {
  return getClientIpFromHeaders(headerStore);
}
