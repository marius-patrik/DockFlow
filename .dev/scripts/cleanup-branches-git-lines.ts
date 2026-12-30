import { run } from './cleanup-branches-run';

export async function gitLines(args: string[], cwd?: string): Promise<string[]> {
  const r = await run(['git', ...args], cwd ? { cwd } : {});
  if (r.code !== 0) throw new Error(`git ${args.join(' ')}: ${r.out.trim()}`);
  return r.out
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}
