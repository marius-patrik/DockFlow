import { IDEMPOTENCY_TTL_MS } from './idempotency';

/**
 * Replay-window length, operator-configurable via
 * `DOCKFLOW_IDEMPOTENCY_TTL_HOURS` (whole hours, 1–720); the 24 h
 * default matches the foundation. An invalid value fails closed
 * rather than silently picking a window.
 */
export function resolveIdempotencyTtlMs(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.DOCKFLOW_IDEMPOTENCY_TTL_HOURS?.trim();
  if (!raw) return IDEMPOTENCY_TTL_MS;
  const hours = Number(raw);
  if (!Number.isSafeInteger(hours) || hours < 1 || hours > 720) {
    throw new Error(
      `idempotency: DOCKFLOW_IDEMPOTENCY_TTL_HOURS must be whole hours 1-720, got ${raw}`,
    );
  }
  return hours * 60 * 60 * 1000;
}
