/**
 * Commit-count versioning (Patrik 2026-12-27): the version number always
 * adds up to the number of commits and never resets.
 *
 * Shape stays semver-like for tooling (package.json, Tauri):
 * `MAJOR.MINOR.<total commit count>`, e.g. `0.1.2314` at commit 2314.
 * MAJOR/MINOR are the release line from package.json and may be bumped by
 * hand; the third number is NOT a patch counter — it is the global commit
 * count, so bumping MAJOR or MINOR never resets it (`0.1.2314` -> `1.0.2315`,
 * not `1.0.0`). Every commit increments the version by exactly one.
 * Contract: docs/plans/commit-count-versioning.md.
 */
export function versionForCommitCount(baseVersion: unknown, commitCount: unknown): string {
  const match = typeof baseVersion === 'string' ? /^(\d+)\.(\d+)\.\d+$/.exec(baseVersion) : null;
  const major = match ? match[1] : '0';
  const minor = match ? match[2] : '1';
  const count =
    typeof commitCount === 'number' && Number.isFinite(commitCount) && commitCount > 0
      ? Math.floor(commitCount)
      : 0;
  return `${major}.${minor}.${count}`;
}
