/**
 * Install the repo git hooks (.githooks/pre-commit ->
 * worktree-guard) by pointing core.hooksPath at .githooks. Shared
 * across all worktrees of this repo, so run once per clone. Refuses
 * to silently override an existing non-default hooksPath (the Muse
 * VM sets /dev/null): pass --force to replace it deliberately.
 *
 * Usage: bun scripts/install-hooks.ts [--force]
 */
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');
async function gitConfig(args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['git', 'config', ...args], {
    cwd: root,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const out = await new Response(proc.stdout).text();
  return { code: await proc.exited, out: out.trim() };
}

const current = await gitConfig(['--get', 'core.hooksPath']);
if (current.out === '.githooks') {
  console.log('install-hooks: core.hooksPath already .githooks');
  process.exit(0);
}
if (current.out && !process.argv.includes('--force')) {
  console.error(
    `install-hooks: core.hooksPath is "${current.out}" — not overriding without --force`,
  );
  process.exit(1);
}
const set = await gitConfig(['core.hooksPath', '.githooks']);
if (set.code !== 0) {
  console.error('install-hooks: git config failed');
  process.exit(1);
}
console.log('install-hooks: core.hooksPath=.githooks (pre-commit worktree-guard active)');
