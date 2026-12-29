/**
 * Monotonic optimistic-concurrency base: a save base only ever moves
 * forward. A stale query result landing after a successful save must
 * never regress the base, or the next save 409s against our own write.
 */
export function advanceSaveBase(
  current: string | undefined,
  candidate: string | undefined,
): string | undefined {
  if (!candidate) return current;
  if (!current) return candidate;
  return new Date(candidate).getTime() > new Date(current).getTime() ? candidate : current;
}
