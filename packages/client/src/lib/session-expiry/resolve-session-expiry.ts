export type SessionExpiryState = 'unknown' | 'ok' | 'expiring' | 'expired';

export interface SessionExpiry {
  state: SessionExpiryState;
  /** Whole minutes until expiry, rounded up; 0 once expired, null when unknown. */
  minutesLeft: number | null;
}

/** Warn this long before the session ends, so work can be saved / re-auth done in place. */
export const SESSION_EXPIRY_WARN_MS = 15 * 60_000;

/**
 * Classify a session expiry instant (UX §17: warn before, preserve work,
 * re-auth in place). Junk/missing expiry is `unknown` and never warns —
 * a session the client cannot date must not nag or claim to be expired.
 */
export function resolveSessionExpiry(
  expiresAt: Date | string | number | null | undefined,
  nowMs: number,
  warnWithinMs: number = SESSION_EXPIRY_WARN_MS,
): SessionExpiry {
  const expiryMs =
    expiresAt instanceof Date
      ? expiresAt.getTime()
      : typeof expiresAt === 'number'
        ? expiresAt
        : typeof expiresAt === 'string'
          ? Date.parse(expiresAt)
          : Number.NaN;
  if (!Number.isFinite(expiryMs) || !Number.isFinite(nowMs)) {
    return { state: 'unknown', minutesLeft: null };
  }
  const remainingMs = expiryMs - nowMs;
  if (remainingMs <= 0) return { state: 'expired', minutesLeft: 0 };
  const minutesLeft = Math.ceil(remainingMs / 60_000);
  return remainingMs <= warnWithinMs
    ? { state: 'expiring', minutesLeft }
    : { state: 'ok', minutesLeft };
}
