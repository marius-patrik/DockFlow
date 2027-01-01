/** Canonical tag `v0.1.<build>` (dev: `v0.1.<build>-dev`) -> build, or null.
 * Bare `v<build>` tags are the pre-#1900 defect and never parse. */
export function parseReleaseTag(tag: string): number | null {
  const match = /^v\d+\.\d+\.([0-9]+)(?:-dev)?$/.exec(tag.trim());
  return match ? Number(match[1]) : null;
}
