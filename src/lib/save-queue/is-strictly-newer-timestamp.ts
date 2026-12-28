/**
 * True only when `candidate` is a parseable timestamp strictly after
 * `base`. Equal timestamps mean "already in sync", never "push
 * again": treating equality as local-newer re-saves the same record
 * on every refetch, each save bumping the server `updatedAt` so the
 * next refetch re-saves again — a self-sustaining save loop that
 * also stales every other client's optimistic-concurrency base.
 */
export function isStrictlyNewerTimestamp(
  candidate: string | null | undefined,
  base: string | null | undefined,
): boolean {
  if (!candidate || !base) return false;
  const candidateTime = new Date(candidate).getTime();
  const baseTime = new Date(base).getTime();
  return !Number.isNaN(candidateTime) && !Number.isNaN(baseTime) && candidateTime > baseTime;
}
