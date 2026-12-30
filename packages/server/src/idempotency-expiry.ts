import { IDEMPOTENCY_TTL_MS } from './idempotency';

export function idempotencyExpiry(
  now: Date = new Date(),
  ttlMs: number = IDEMPOTENCY_TTL_MS,
): Date {
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 1) {
    throw new Error(`idempotency: invalid ttlMs ${ttlMs}`);
  }
  return new Date(now.getTime() + ttlMs);
}
