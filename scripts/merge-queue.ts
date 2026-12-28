/**
 * Serial integration queue (docs/plans/autonomy.md phase 2): merges
 * one agent branch into dev at a time under an integration lock,
 * then runs the fast deterministic gates on the merged tree. A
 * failed gate leaves the merge in place and reports — reverting is a
 * human/integration decision, never silent. Refuses to run with a
 * dirty integration checkout (that is how slices got swept into
 * each other's commits) or from anywhere but the dev worktree.
 * Branch model (Patrik 2026-12-27): worktrees branch off dev and
 * merge into dev; main is the release/promotion branch, updated
 * only by promoting dev (PR dev -> main), never by slice merges.
 * ALL merges go through GitHub PRs (Patrik 2026-12-27 23:03):
 * main + dev are branch-protected (PR required, no direct/force
 * push, no deletion, admins included). The local merge here only
 * verifies the merged tree; the real merge is the PR into dev,
 * after which local dev fast-forwards to GitHub dev.
 *
 * Usage:
 *   bun scripts/merge-queue.ts <branch> [--dry-run] [--skip-gates]
 * Landing policy (lever C, ADR-0036, scripts/landing-policy.ts):
 * serial only at <=4 ready PRs; 5-12 warns to batch, >=13 refuses
 * serial and names the mega-batch command. No coordinator call.
 * Gates: quality zero gates + docs-drift + autonomy-smoke (fast, deterministic).
 * Full verify stays on the quiet tree / CI; typecheck via heavy-gate
 * is the caller's call when the slice touched types broadly.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { withRateLimitBackoff } from './landing-automation';
import { landingDecision } from './landing-policy';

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
  if (current !== 'dev') {
    console.error(`merge-queue: run from the dev worktree (currently on ${current || 'detached'})`);
    process.exit(1);
  }
  const dirty = (await git(['status', '--porcelain'], true)).out.trim();
  if (dirty) {
    console.error('merge-queue: dev checkout is dirty — commit/stash slices atomically first:');
    console.error(dirty.split('\n').slice(0, 20).join('\n'));
    process.exit(1);
  }
  const exists = await git(['rev-parse', '--verify', '--quiet', branch], true);
  if (exists.code !== 0) {
    console.error(`merge-queue: branch ${branch} not found`);
    process.exit(1);
  }
  // Policy gate: pile size decides serial vs batch vs mega.
  if (!process.argv.includes('--force-serial')) {
    const ghList = Bun.spawnSync(
      [
        'gh',
        'pr',
        'list',
        '--base',
        'dev',
        '--state',
        'open',
        '--json',
        'isDraft',
        '--limit',
        '200',
      ],
      { cwd: root, stdout: 'pipe', stderr: 'pipe' },
    );
    if (ghList.exitCode === 0) {
      const ready = (JSON.parse(ghList.stdout.toString()) as { isDraft: boolean }[]).filter(
        (pr) => !pr.isDraft,
      ).length;
      const policy = landingDecision(ready);
      console.log(`merge-queue: landing policy ${policy.mode} — ${policy.reason}`);
      if (policy.mode === 'mega') {
        console.error(`merge-queue: refusing serial merge; run: ${policy.command}`);
        console.error('merge-queue: --force-serial overrides (record why in TODO)');
        process.exit(1);
      }
      if (policy.mode === 'batch') {
        console.log(`merge-queue: batch train preferred (${policy.command}); continuing serial`);
      }
    } else {
      console.log('merge-queue: WARNING ready-PR count unavailable (gh), policy gate skipped');
    }
  }
  const ahead = (await git(['rev-list', '--count', `dev..${branch}`], true)).out.trim();
  console.log(`merge-queue: ${branch} is ${ahead} commit(s) ahead of dev`);
  if (ahead === '0') {
    console.log('merge-queue: nothing to merge (already integrated)');
    process.exit(0);
  }
  if (dryRun) {
    console.log('merge-queue: dry run — no merge performed');
    process.exit(0);
  }
  const preMerge = (await git(['rev-parse', 'dev'], true)).out.trim();
  const merge = await git(['merge', '--no-edit', branch]);
  if (merge.code !== 0) {
    console.error(
      'merge-queue: merge conflict — resolve in dev, or abort and send back to the slot',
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
  // Gates green on the merged tree. The local merge is verification
  // only: undo it, push the branch, merge via PR into dev on GitHub
  // (all merges through PRs, Patrik 2026-12-27 23:03), then
  // fast-forward local dev to the GitHub result.
  await git(['reset', '--hard', preMerge]);
  const push = Bun.spawn(['bun', 'scripts/github-push.ts', branch], {
    cwd: root,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if ((await push.exited) !== 0) {
    console.error(
      'merge-queue: GitHub push FAILED — branch is local only, push before reporting done',
    );
    process.exit(1);
  }
  // Local gh (authenticated on VM) with rate-limit backoff retrying
  // the same request; REST existence check first so a retry reuses
  // the open PR. Auto-merge is armed (merge commit) instead of a
  // blind merge attempt: GitHub lands it when required checks pass.
  const gh = async (ghArgs: string[]) =>
    withRateLimitBackoff(
      async () => {
        const proc = Bun.spawn(['gh', ...ghArgs], {
          cwd: root,
          stdout: 'pipe',
          stderr: 'pipe',
        });
        const out =
          (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
        return { code: await proc.exited, out };
      },
      { log: (m) => console.log(`merge-queue: ${m}`) },
    );
  const existing = await gh([
    'api',
    `repos/marius-patrik/DockFlow/pulls?state=open&head=marius-patrik:${branch}`,
  ]);
  if (existing.code !== 0 || existing.out.trim() === '[]') {
    const created = await gh([
      'pr',
      'create',
      '--repo',
      'marius-patrik/DockFlow',
      '--base',
      'dev',
      '--head',
      branch,
      '--title',
      `merge: ${branch} into dev`,
      '--body',
      'Integrated via merge-queue: local merged-tree gates green.',
    ]);
    if (created.code !== 0) {
      console.error(`merge-queue: PR create FAILED — ${created.out.trim().slice(-300)}`);
      process.exit(1);
    }
  }
  const armed = await gh([
    'pr',
    'merge',
    branch,
    '--repo',
    'marius-patrik/DockFlow',
    '--auto',
    '--merge',
  ]);
  if (armed.code !== 0 && !/already|merged/i.test(armed.out)) {
    console.error(
      `merge-queue: auto-merge arm FAILED — branch is pushed, PR open: ${armed.out.trim().slice(-300)}`,
    );
    process.exit(1);
  }
  console.log(
    `merge-queue: ${branch} PR open with auto-merge armed (lands on green required checks)`,
  );
  await git(['fetch', 'origin', 'dev']);
  await git(['reset', '--hard', 'origin/dev']);
  console.log(
    `merge-queue: ${branch} PR auto-merge armed (gates green); local dev synced to origin/dev`,
  );
  console.log(
    'merge-queue: release the slot (bun scripts/agent-slot.ts release <n>) and remove its worktree',
  );
} finally {
  rmSync(lockDir, { recursive: true, force: true });
}
