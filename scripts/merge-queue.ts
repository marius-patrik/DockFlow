/**
 * Serial integration queue (docs/plans/autonomy.md phase 2): merges
 * one agent branch into main at a time under an integration lock,
 * then runs the fast deterministic gates on the merged tree. A
 * failed gate leaves the merge in place and reports — reverting is a
 * human/integration decision, never silent. Refuses to run with a
 * dirty main checkout (that is how slices got swept into each
 * other's commits) or from anywhere but the main worktree.
 *
 * Usage:
 *   bun scripts/merge-queue.ts <branch> [--dry-run] [--skip-gates]
 * Gates: ratchets + docs-drift + autonomy-smoke (fast, deterministic).
 * Full verify stays on the quiet tree / CI; typecheck via heavy-gate
 * is the caller's call when the slice touched types broadly.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');
const branch = process.argv[2];
const dryRun = process.argv.includes('--dry-run');
const skipGates = process.argv.includes('--skip-gates');
if (!branch || branch.startsWith('-')) {
  console.error('usage: bun scripts/merge-queue.ts <branch> [--dry-run] [--skip-gates]');
  process.exit(2);
}

async function git(args: string[], capture = false): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['git', ...args], {
    cwd: root,
    stdout: capture ? 'pipe' : 'inherit',
    stderr: capture ? 'pipe' : 'inherit',
  });
  const out = capture ? await new Response(proc.stdout).text() : '';
  return { code: await proc.exited, out };
}

// Integration lock: one merge at a time across coordinators.
const lockDir = path.join(tmpdir(), 'dockflow-merge-queue.lock');
try {
  mkdirSync(lockDir);
} catch {
  console.error('merge-queue: another integration is running — wait, do not merge in parallel');
  process.exit(1);
}

// process.exit() inside the try bypasses finally — release on exit too.
process.on('exit', () => rmSync(lockDir, { recursive: true, force: true }));

try {
  const current = (await git(['branch', '--show-current'], true)).out.trim();
  if (current !== 'main') {
    console.error(
      `merge-queue: run from the main worktree (currently on ${current || 'detached'})`,
    );
    process.exit(1);
  }
  const dirty = (await git(['status', '--porcelain'], true)).out.trim();
  if (dirty) {
    console.error('merge-queue: main checkout is dirty — commit/stash slices atomically first:');
    console.error(dirty.split('\n').slice(0, 20).join('\n'));
    process.exit(1);
  }
  const exists = await git(['rev-parse', '--verify', '--quiet', branch], true);
  if (exists.code !== 0) {
    console.error(`merge-queue: branch ${branch} not found`);
    process.exit(1);
  }
  const ahead = (await git(['rev-list', '--count', `main..${branch}`], true)).out.trim();
  console.log(`merge-queue: ${branch} is ${ahead} commit(s) ahead of main`);
  if (ahead === '0') {
    console.log('merge-queue: nothing to merge (already integrated)');
    process.exit(0);
  }
  if (dryRun) {
    console.log('merge-queue: dry run — no merge performed');
    process.exit(0);
  }
  const merge = await git(['merge', '--no-edit', branch]);
  if (merge.code !== 0) {
    console.error(
      'merge-queue: merge conflict — resolve in main, or abort and send back to the slot',
    );
    process.exit(1);
  }
  if (!skipGates) {
    for (const gate of [
      'scripts/ratchets.ts',
      'scripts/docs-drift.ts',
      'scripts/autonomy-smoke.ts',
    ]) {
      const proc = Bun.spawn(['bun', gate], { cwd: root, stdout: 'inherit', stderr: 'inherit' });
      if ((await proc.exited) !== 0) {
        console.error(
          `merge-queue: gate ${gate} FAILED on merged tree — merge left in place, fix or revert deliberately`,
        );
        process.exit(1);
      }
    }
  }
  // Every commit goes straight to GitHub (Patrik 2026-12-27 22:55).
  // main is PR-protected on GitHub; branch + dev push directly,
  // main updates via promotion PR from dev.
  const push = Bun.spawn(['bun', 'scripts/github-push.ts', 'dev', branch], {
    cwd: root,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if ((await push.exited) !== 0) {
    console.error('merge-queue: GitHub push FAILED — merge is local only, push before reporting done');
    process.exit(1);
  }
  console.log(`merge-queue: ${branch} integrated into main, gates green, pushed to GitHub`);
  console.log(
    'merge-queue: release the slot (bun scripts/agent-slot.ts release <n>) and remove its worktree',
  );
} finally {
  rmSync(lockDir, { recursive: true, force: true });
}
