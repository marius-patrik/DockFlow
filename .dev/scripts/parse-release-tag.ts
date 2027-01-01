/**
 * Release tags carry the full canonical version: `v0.1.7915` (stable)
 * or `v0.1.7915-dev` (dev channel) — the same `0.1.<build>` the
 * installer, updater manifest and in-client display carry. A bare
 * `v<build>` tag is not a release tag. Returns the build number.
 */
export function parseReleaseTag(tag: string): number | null {
  const match = /^v\d+\.\d+\.(\d+)(?:-dev)?$/.exec(tag.trim());
  return match ? Number(match[1]) : null;
}

/** True when `tag` is exactly the release tag for `version` on either channel. */
export function isReleaseTagForVersion(tag: string, version: string): boolean {
  return tag === `v${version}` || tag === `v${version}-dev`;
}
