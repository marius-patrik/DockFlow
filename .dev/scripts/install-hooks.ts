/**
 * Install the repo git hooks (.githooks/pre-commit worktree-guard,
 * .githooks/post-commit push-to-origin: local=remote enforcement,
 * 2026-12-28). Runs via package.json prepare, once per clone.
 *
 * Hooks are copied into the shared git-common-dir/hooks and
 * core.hooksPath is pointed at .githooks. Measured 2026-12-28: the
 * Muse VM git wrapper sanitises repo config (hooksPath forced to
 * /dev/null) and wipes .git/hooks on git invocations, so hooks
 * cannot enforce on the VM — the dockflow-branch-sync systemd
 * timer (5 min, exit-failure on mismatch) is the VM enforcement.
 * Hooks still enforce on normal clones (Mac/desktop).
 *
 * Usage: bun .dev/scripts/install-hooks.ts [--force]
 */
import { chmodSync, copyFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');
// prepare also runs where there is no clone to hook into: the app
// container's install layer (Dockerfile copies only this script in
// before `bun install`) and source tarballs. Hooks are a clone-only
// concern, so skip instead of failing the install.
if (!existsSync(path.join(root, '.git')) || !existsSync(path.join(root, '.githooks'))) {
  console.log('install-hooks: skipping, not a git checkout with .githooks');
  process.exit(0);
}
async function git(args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const out = await new Response(proc.stdout).text();
  return { code: await proc.exited, out: out.trim() };
}

const commonDir = (await git(['rev-parse', '--git-common-dir'])).out;
const hooksDir = path.isAbsolute(commonDir)
  ? path.join(commonDir, 'hooks')
  : path.join(root, commonDir, 'hooks');
const installed: string[] = [];
for (const name of readdirSync(path.join(root, '.githooks'))) {
  const dest = path.join(hooksDir, name);
  copyFileSync(path.join(root, '.githooks', name), dest);
  chmodSync(dest, 0o755);
  installed.push(name);
}
console.log(`install-hooks: installed ${installed.join(', ')} into ${hooksDir}`);
// TODO merge driver (.gitattributes merge=todo): rows merge by item,
// never line-union duplicates. Best effort like hooksPath below.
await git(['config', 'merge.todo.name', 'Dockflow TODO table merge by item']);
await git(['config', 'merge.todo.driver', 'bun .dev/scripts/todo-merge-driver.ts %O %A %B']);

// Best effort: also point core.hooksPath at .githooks for clones
// where config persists (Mac/desktop). Refuse to override a real
// custom hooksPath without --force; /dev/null means hooks disabled.
const current = await git(['config', '--get', 'core.hooksPath']);
if (current.out && current.out !== '/dev/null' && current.out !== '.githooks') {
  if (!process.argv.includes('--force')) {
    console.log(
      `install-hooks: leaving custom core.hooksPath "${current.out}" (copied hooks active)`,
    );
    process.exit(0);
  }
}
await git(['config', 'core.hooksPath', '.githooks']);
const after = await git(['config', '--get', 'core.hooksPath']);
console.log(
  after.out === '.githooks'
    ? 'install-hooks: core.hooksPath=.githooks'
    : `install-hooks: core.hooksPath forced to "${after.out}" by environment — copied .git/hooks are the enforcement`,
);
