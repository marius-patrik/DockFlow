/**
 * Explicit version prune policy (database.md §10): named versions are
 * never pruned, the newest version overall is never pruned, and only
 * unnamed versions beyond the newest `keepLatestUnnamed` unnamed ones
 * are prunable. Pure so the policy is unit-tested without a database;
 * the delete itself runs audited under the append-only purge GUC in
 * `prune-node-versions.ts`.
 */
export interface PrunableVersion {
  versionNo: number;
  name: string | null;
}

export function selectPrunableVersions(
  versions: ReadonlyArray<PrunableVersion>,
  keepLatestUnnamed: number,
): number[] {
  if (!Number.isInteger(keepLatestUnnamed) || keepLatestUnnamed < 0) {
    throw new Error('keepLatestUnnamed must be a non-negative integer');
  }
  const newest = versions.reduce((max, v) => Math.max(max, v.versionNo), 0);
  const unnamedDesc = versions
    .filter((v) => !v.name?.trim())
    .map((v) => v.versionNo)
    .sort((a, b) => b - a);
  return unnamedDesc.slice(keepLatestUnnamed).filter((versionNo) => versionNo !== newest);
}
