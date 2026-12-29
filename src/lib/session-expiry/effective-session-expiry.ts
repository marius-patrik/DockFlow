/**
 * The expiry the warning surface should judge (UX §17). A live
 * session's expiry always wins. When the session query comes back
 * empty, the last known expiry still counts if it has already
 * passed: a tab asleep (or throttled) through the deadline refetches
 * to "no session" before any warning tick runs, and without the
 * remembered expiry that user is silently signed out with no
 * re-auth prompt. A remembered expiry still in the future means the
 * user signed out on purpose — no warning.
 */
export function effectiveSessionExpiry(
  current: Date | string | number | null | undefined,
  lastKnown: Date | string | number | null | undefined,
  nowMs: number,
): Date | string | number | undefined {
  if (current !== null && current !== undefined) return current;
  if (lastKnown === null || lastKnown === undefined) return undefined;
  const lastMs =
    lastKnown instanceof Date
      ? lastKnown.getTime()
      : typeof lastKnown === 'number'
        ? lastKnown
        : Date.parse(lastKnown);
  return Number.isFinite(lastMs) && lastMs <= nowMs ? lastKnown : undefined;
}
