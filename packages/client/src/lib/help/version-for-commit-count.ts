/**
 * Canonical Dockflow version (2026-12-31): the build number is the
 * total git commit count and the version is `<major>.<minor>.<build>`
 * exactly — build 7915 is `0.1.7915` everywhere (GitHub tag
 * `v0.1.7915-dev`, installer, updater manifest, in-client display),
 * never a remainder. The base version carries the chosen
 * major/minor; patch is the build number itself, so semver order
 * matches commit order and the patch field reads back as the count.
 */
export function versionForCommitCount(baseVersion: unknown, commitCount: unknown): string {
  const match = typeof baseVersion === 'string' ? /^(\d+)\.(\d+)\.\d+$/.exec(baseVersion) : null;
  const major = match ? Number(match[1]) : 0;
  const minor = match ? Number(match[2]) : 1;
  const patch =
    typeof commitCount === 'number' && Number.isFinite(commitCount) && commitCount > 0
      ? Math.floor(commitCount)
      : 0;
  return `${major}.${minor}.${patch}`;
}
