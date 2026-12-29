/**
 * Token-bucket rate limiter (database.md §22): counters live outside
 * the main tables — in-process today, the same shape a Redis/unlogged
 * counter takes when multi-instance measurement demands it. One
 * bucket per key (actor), continuous refill, explicit retry delay so
 * callers back off instead of hammering.
 */
export interface RateLimiter {
  take(key: string): { allowed: true } | { allowed: false; retryAfterMs: number };
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const now = options.now ?? Date.now;
  const refillPerMs = options.limit / options.windowMs;
  const buckets = new Map<string, { tokens: number; updatedAt: number }>();
  return {
    take(key) {
      const at = now();
      const bucket = buckets.get(key) ?? { tokens: options.limit, updatedAt: at };
      bucket.tokens = Math.min(
        options.limit,
        bucket.tokens + (at - bucket.updatedAt) * refillPerMs,
      );
      bucket.updatedAt = at;
      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        buckets.set(key, bucket);
        return { allowed: true };
      }
      buckets.set(key, bucket);
      return { allowed: false, retryAfterMs: Math.ceil((1 - bucket.tokens) / refillPerMs) };
    },
  };
}
