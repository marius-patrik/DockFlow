/**
 * Monotonic record-version base (database.md §10): the last known
 * server `version` only ever moves forward. A stale query result
 * landing after a successful save must never regress it, or the next
 * save names a stale `baseVersion` and conflicts against our own
 * write. Null/undefined/non-positive candidates carry no information
 * (older server, no row yet) and leave the known version standing,
 * so the timestamp base remains the fallback precondition.
 */
export function advanceSaveVersion(
  current: number | undefined,
  candidate: number | null | undefined,
): number | undefined {
  if (candidate === null || candidate === undefined || candidate < 1) return current;
  if (current === undefined) return candidate;
  return candidate > current ? candidate : current;
}
