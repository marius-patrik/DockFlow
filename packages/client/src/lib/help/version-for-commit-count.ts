/**
 * Canonical version (issue #1900, Patrik 2026-12-31): `0.1.<build>`
 * where <build> is the total commit count — the same string on
 * GitHub (tag `v0.1.<build>`), in the installer, the updater/host
 * manifests and the in-client display. The base version carries the
 * chosen major/minor; patch IS the build number, never a remainder,
 * so the version a user reads inside the client matches the release
 * they downloaded it from.
 */
export function versionForCommitCount(baseVersion: unknown, commitCount: unknown): string {
  const match = typeof baseVersion === 'string' ? /^(\d+)\.(\d+)\.\d+$/.exec(baseVersion) : null;
  const major = match ? Number(match[1]) : 0;
  const minor = match ? Number(match[2]) : 1;
  const count =
    typeof commitCount === 'number' && Number.isFinite(commitCount) && commitCount > 0
      ? Math.floor(commitCount)
      : 0;
  return `${major}.${minor}.${count}`;
}
