import { TRPCError } from '@trpc/server';

// Naive per-user HIBP rate limit (the upstream API is free but shared).
const hibpHits = new Map<string, number[]>();
export function checkHibpRateLimit(userId: string) {
  const now = Date.now();
  const hits = (hibpHits.get(userId) ?? []).filter((at) => now - at < 60_000);
  if (hits.length >= 60) {
    throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Breach check rate limit' });
  }
  hits.push(now);
  hibpHits.set(userId, hits);
}
