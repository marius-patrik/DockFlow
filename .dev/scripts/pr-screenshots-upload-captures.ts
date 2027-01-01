import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { CapturedSurface } from './pr-screenshots';
import { gh } from './pr-screenshots-gh';
import { canonicalScreenshotPath } from './screenshot-canonical';

/**
 * Replace each captured surface's canonical screenshot
 * (`.dev/screenshots/<surface-id>.png`) in place on the target
 * branch — the PR branch for a PR, `dev` for a landing push.
 * Exactly one screenshot per surface: the old capture is
 * overwritten, never archived under a per-PR/per-landing prefix,
 * and there is no separate screenshots branch. A surface that
 * could not be opened never replaces its canonical file, since
 * its capture shows a prior surface.
 */
export async function uploadCaptures(input: {
  repo: string;
  branch: string;
  label: string;
  sha: string;
  outDir: string;
  captured: CapturedSurface[];
}): Promise<number> {
  let replaced = 0;
  for (const shot of input.captured) {
    if (!shot.file || !shot.opened) continue;
    const content = readFileSync(path.join(input.outDir, shot.file)).toString('base64');
    const filePath = canonicalScreenshotPath(shot.id);
    // Concurrent PR screenshot jobs write the same branch; a PUT that
    // loses the race (branch moved / stale blob sha) is retried with a
    // fresh existing-sha read instead of failing the check.
    let lastError = '';
    let uploaded = false;
    for (let attempt = 0; attempt < 6 && !uploaded; attempt++) {
      if (attempt > 0) await Bun.sleep(1000 * attempt);
      const existing = await gh([
        'api',
        `repos/${input.repo}/contents/${filePath}?ref=${input.branch}`,
        '--jq',
        '.sha',
      ]);
      const body: Record<string, string> = {
        message: `screenshots: ${input.label} ${shot.id} at ${input.sha.slice(0, 9)}`,
        content,
        branch: input.branch,
      };
      if (existing.code === 0 && existing.out) body.sha = existing.out;
      const put = await gh(
        ['api', '--method', 'PUT', `repos/${input.repo}/contents/${filePath}`, '--input', '-'],
        JSON.stringify(body),
      );
      if (put.code === 0) {
        uploaded = true;
      } else {
        lastError = put.err || put.out;
      }
    }
    if (!uploaded) throw new Error(`upload ${filePath} to ${input.branch} failed: ${lastError}`);
    replaced++;
    console.log(`pr-screenshots: replaced ${filePath} on ${input.branch}`);
  }
  return replaced;
}
