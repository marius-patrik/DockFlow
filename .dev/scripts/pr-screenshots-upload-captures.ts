import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { CapturedSurface } from './pr-screenshots';
import { gh } from './pr-screenshots-gh';

/** Upload captures to the dedicated screenshots branch under a prefix. */
export async function uploadCaptures(input: {
  repo: string;
  prefix: string;
  label: string;
  sha: string;
  outDir: string;
  captured: CapturedSurface[];
}): Promise<void> {
  // Ensure the dedicated screenshots branch exists (orphan content
  // only ever written by this script; based on dev tip once).
  const branch = await gh(['api', `repos/${input.repo}/branches/screenshots`, '--jq', '.name']);
  if (branch.code !== 0) {
    const dev = await gh(['api', `repos/${input.repo}/git/ref/heads/dev`, '--jq', '.object.sha']);
    if (dev.code !== 0) throw new Error('cannot read dev ref to create screenshots branch');
    const created = await gh(
      ['api', `repos/${input.repo}/git/refs`, '--input', '-'],
      JSON.stringify({ ref: 'refs/heads/screenshots', sha: dev.out }),
    );
    if (created.code !== 0) throw new Error('cannot create screenshots branch');
  }
  for (const shot of input.captured) {
    if (!shot.file) continue;
    const content = readFileSync(path.join(input.outDir, shot.file)).toString('base64');
    const filePath = `${input.prefix}/${shot.file}`;
    // Concurrent PR screenshot jobs write the same branch; a PUT that
    // loses the race (branch moved / stale blob sha) is retried with a
    // fresh existing-sha read instead of failing the check.
    let lastError = '';
    let uploaded = false;
    for (let attempt = 0; attempt < 6 && !uploaded; attempt++) {
      if (attempt > 0) await Bun.sleep(1000 * attempt);
      const existing = await gh([
        'api',
        `repos/${input.repo}/contents/${filePath}?ref=screenshots`,
        '--jq',
        '.sha',
      ]);
      const body: Record<string, string> = {
        message: `screenshots: ${input.label} ${shot.id} at ${input.sha.slice(0, 9)}`,
        content,
        branch: 'screenshots',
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
    if (!uploaded) throw new Error(`upload ${filePath} failed: ${lastError}`);
    console.log(`pr-screenshots: uploaded ${filePath}`);
  }
}
