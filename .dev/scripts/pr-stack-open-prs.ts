import { repoSlug, type StackPr } from './pr-stack';

export async function openPrs(): Promise<StackPr[]> {
  const proc = Bun.spawn(
    [
      'gh',
      'pr',
      'list',
      '--repo',
      repoSlug,
      '--limit',
      '200',
      '--json',
      'number,headRefName,baseRefName,isDraft',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const out = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) throw new Error(`gh pr list failed: ${out.slice(0, 300)}`);
  return JSON.parse(out) as StackPr[];
}
