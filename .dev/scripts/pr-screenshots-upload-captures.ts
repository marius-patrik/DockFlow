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
    if (put.code !== 0) throw new Error(`upload ${filePath} failed`);
    console.log(`pr-screenshots: uploaded ${filePath}`);
  }
}
