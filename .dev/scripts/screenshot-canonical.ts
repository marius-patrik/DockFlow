/**
 * Canonical screenshots (Patrik, 2027-01-01): exactly one
 * screenshot per surface, living in the repo at
 * `.dev/screenshots/<surface-id>.png`, replaced in place by the
 * screenshots automation on the PR branch / `dev`. No separate
 * screenshots branch, no per-PR/per-landing archive folders, no
 * second copy of a surface: the surface registry
 * (SCREENSHOT_SURFACES in pr-screenshots.ts) enumerates the set,
 * this module derives every path and the gate verdict from it.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const SCREENSHOT_DIR = '.dev/screenshots';
export const SCREENSHOT_README = 'README.md';

export function canonicalScreenshotPath(surfaceId: string): string {
  return `${SCREENSHOT_DIR}/${surfaceId}.png`;
}

export function canonicalScreenshotUrl(input: {
  repo: string;
  branch: string;
  surfaceId: string;
  sha: string;
}): string {
  return `https://raw.githubusercontent.com/${input.repo}/${input.branch}/${canonicalScreenshotPath(input.surfaceId)}?v=${input.sha}`;
}

/** Surface ids that already have their canonical screenshot. */
export function existingCanonicalScreenshotIds(root: string): string[] {
  const dir = path.join(root, SCREENSHOT_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.png'))
    .map((name) => name.slice(0, -'.png'.length))
    .sort();
}

/**
 * Gate verdict for a `.dev/screenshots` listing: exactly one
 * `<surface-id>.png` per registered surface plus the README.
 * Missing, extra, duplicated, nested, or non-canonical names are
 * each named; an empty result means the set is exact.
 */
export function checkCanonicalScreenshots(entries: string[], surfaceIds: string[]): string[] {
  const problems: string[] = [];
  const expected = new Set(surfaceIds.map((id) => `${id}.png`));
  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry === SCREENSHOT_README) continue;
    if (seen.has(entry)) problems.push(`duplicate screenshot entry: ${entry}`);
    seen.add(entry);
    if (entry.includes('/')) problems.push(`nested screenshot entry (canonical is flat): ${entry}`);
    else if (!expected.has(entry))
      problems.push(
        `non-canonical screenshot: ${entry} (expected exactly one <surface-id>.png per registered surface)`,
      );
  }
  for (const id of surfaceIds)
    if (!seen.has(`${id}.png`))
      problems.push(`missing canonical screenshot: ${canonicalScreenshotPath(id)}`);
  return problems;
}
