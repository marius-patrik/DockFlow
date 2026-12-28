/**
 * Semver parts sum to total commit count, never reset
 * (Patrik 2026-12-29): e.g. commit 6347 -> `3.6340.4`
 * (3 + 6340 + 4 = 6347). Major increments on main promotion;
 * dev merges increment minor or patch by PR tag. The base
 * version carries the chosen major/minor; patch is the remainder
 * so the parts always add up to the exact commit count.
 */
export function versionForCommitCount(baseVersion: unknown, commitCount: unknown): string {
  const match = typeof baseVersion === 'string' ? /^(\d+)\.(\d+)\.\d+$/.exec(baseVersion) : null;
  const major = match ? Number(match[1]) : 0;
  const minor = match ? Number(match[2]) : 1;
  const count =
    typeof commitCount === 'number' && Number.isFinite(commitCount) && commitCount > 0
      ? Math.floor(commitCount)
      : major + minor;
  const patch = Math.max(0, count - major - minor);
  return `${major}.${minor}.${patch}`;
}
