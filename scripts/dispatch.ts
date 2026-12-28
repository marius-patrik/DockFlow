/**
 * Worktree-by-default dispatch (docs/plans/autonomy.md phase 2): the
 * one entry point a coordinator uses to start an implementation
 * agent. Claims a slot, creates its worktree/branch (always — there
 * is no shared-checkout mode), writes the slot env file into the
 * worktree, and prints the task brief skeleton with the slot facts
 * filled in. Integration is the mirror: scripts/merge-queue.ts.
 *
 * Usage: bun scripts/dispatch.ts <task-slug> [--stack-on <branch>]
 *
 * Dependent work stacks (Patrik 2026-12-28, native GitHub PR stacks):
 * --stack-on <parent-branch> branches off the parent tip and the PR
 * bases on the parent, not dev — stacks on stacks, branches off stack
 * branches, independent streams landing bottom-up. Default for any
 * task that needs unlanded work; dev is only for independent work.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { classifyBranches, wipDecision } from './branch-hygiene-classify';
import { admissionDecision, WIP_LIMIT } from './landing-policy';

const root = path.resolve(import.meta.dir, '..');
const task = process.argv[2];
const stackAt = process.argv.indexOf('--stack-on');
const stackOn = stackAt >= 0 ? process.argv[stackAt + 1] : undefined;
if (!task || task.startsWith('-') || (stackAt >= 0 && !stackOn)) {
  console.error('usage: bun scripts/dispatch.ts <task-slug> [--stack-on <parent-branch>]');
  process.exit(2);
}
const prBase = stackOn ?? 'dev';

// WIP limit (Patrik 2026-12-28: prevent recurrence, not periodic
// cleanup): refuse new work while unlanded tips + dirty worktrees
// are at the limit. Integration tasks always dispatch. Escape:
// DOCKFLOW_ALLOW_OVER_WIP=1 (record why in PLAN).
if (!process.env.DOCKFLOW_ALLOW_OVER_WIP) {
  const git = (gitArgs: string[]) =>
    Bun.spawnSync(['git', ...gitArgs], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
      .stdout.toString()
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  const merged = new Set(git(['branch', '--merged', 'origin/dev', '--format=%(refname:short)']));
  const branches = git([
    'for-each-ref',
    'refs/heads',
    '--format=%(refname:short)%09%(objectname)%09%(committerdate:unix)',
  ]).map((line) => {
    const [name, sha, unix] = line.split('\t');
    return {
      name: name ?? '',
      sha: sha ?? '',
      committerUnix: Number(unix) || 0,
      merged: merged.has(name ?? ''),
      containedBy: git(['branch', '--contains', sha ?? '', '--format=%(refname:short)']).filter(
        (s) => s !== name,
      ),
    };
  });
  const { tips } = classifyBranches({
    branches,
    openPrHeads: new Set(),
    openPrBases: new Set(),
    dirty: new Set(),
    current: '',
    nowUnix: Math.floor(Date.now() / 1000),
    minAgeMinutes: 0,
  });
  // Dirty worktrees count toward WIP (was hardcoded 0: dispatch
  // admitted past the limit while agents held dirty trees).
  // Early-stop once dirty alone reaches the limit.
  const wipLimit = Number(process.env.DOCKFLOW_WIP_LIMIT ?? WIP_LIMIT) || WIP_LIMIT;
  let dirtyCount = 0;
  const wtPaths = git(['worktree', 'list', '--porcelain'])
    .filter((l) => l.startsWith('worktree '))
    .map((l) => l.slice(9));
  for (const wt of wtPaths) {
    if (tips.length + dirtyCount >= wipLimit) break;
    const status = Bun.spawnSync(['git', '-C', wt, 'status', '--porcelain'], {
      stdout: 'pipe',
      stderr: 'pipe',
    });
    if (status.exitCode === 0 && status.stdout.toString().trim()) dirtyCount++;
  }
  const decision = wipDecision({
    tips: tips.length,
    dirty: dirtyCount,
    limit: wipLimit,
    slug: task,
  });
  if (!decision.allowed) {
    console.error(`dispatch: ${decision.reason} (tips: ${tips.join(', ')})`);
    console.error('dispatch: run bun run branches:hygiene --apply, land ready PRs, retry');
    process.exit(1);
  }
  // Admission freeze (lever C, ADR-0036): at mega pile size new
  // production slices only grow the invalidation blast radius.
  // gh failure fails open with a warning (offline Mac dispatch);
  // the WIP limit above still applies.
  const gh = Bun.spawnSync(
    ['gh', 'pr', 'list', '--base', 'dev', '--state', 'open', '--json', 'isDraft', '--limit', '200'],
    { cwd: root, stdout: 'pipe', stderr: 'pipe' },
  );
  if (gh.exitCode === 0) {
    const prs = JSON.parse(gh.stdout.toString()) as { isDraft: boolean }[];
    const ready = prs.filter((pr) => !pr.isDraft).length;
    const admission = admissionDecision({ readyPrs: ready, slug: task });
    if (!admission.allowed) {
      console.error(`dispatch: ${admission.reason}`);
      process.exit(1);
    }
  } else {
    console.error('dispatch: WARNING ready-PR count unavailable (gh), admission gate skipped');
  }
}

// Slot claim always creates the worktree (agent-slot claim defaults
// to --worktree since phase 2; --no-worktree is the explicit opt-out
// for read-only/docs slots and is not offered here).
const proc = Bun.spawn(
  ['bun', 'scripts/agent-slot.ts', 'claim', task, ...(stackOn ? ['--base', stackOn] : [])],
  {
    cwd: root,
    env: { ...process.env, DOCKFLOW_MAX_SLOTS: process.env.DOCKFLOW_MAX_SLOTS ?? '16' },
    stdout: 'pipe',
    stderr: 'inherit',
  },
);
const out = await new Response(proc.stdout).text();
if ((await proc.exited) !== 0) {
  console.error(
    'dispatch: slot claim failed (load-aware admission may have refused, exit 75) — queue the task, do not share a checkout',
  );
  process.exit(1);
}
const slot = JSON.parse(out.slice(out.indexOf('{'))) as {
  slot: number;
  branch: string;
  worktree: string;
  devPort: number;
  apiPort: number;
  dbSchema: string;
  scratchDir: string;
};

// Refuse a stale tree: the worktree must be on the claimed branch,
// never a previous agent's leftover checkout at the same path.
const head = Bun.spawnSync(['git', '-C', slot.worktree, 'branch', '--show-current'], {
  stdout: 'pipe',
  stderr: 'pipe',
});
if (head.exitCode !== 0 || head.stdout.toString().trim() !== slot.branch) {
  console.error(
    `dispatch: ${slot.worktree} is not on ${slot.branch} — stale worktree, not dispatching`,
  );
  process.exit(1);
}

// Slot env: sourced by the agent shell / dev servers so parallel
// slots never collide on ports, schema or scratch. Gitignored
// (.slot.env) — per-worktree state, never committed.
const envFile = path.join(slot.worktree, '.slot.env');
writeFileSync(
  envFile,
  [
    `# Dockflow agent slot ${slot.slot} (${task}) — generated by scripts/dispatch.ts`,
    `DOCKFLOW_SLOT=${slot.slot}`,
    `DOCKFLOW_TASK=${task}`,
    `DOCKFLOW_BRANCH=${slot.branch}`,
    `DOCKFLOW_DEV_PORT=${slot.devPort}`,
    `DOCKFLOW_API_PORT=${slot.apiPort}`,
    `DOCKFLOW_DB_SCHEMA=${slot.dbSchema}`,
    `DOCKFLOW_SCRATCH=${slot.scratchDir}`,
    'DOCKFLOW_REQUIRE_WORKTREE=1',
    `DOCKFLOW_PR_BASE=${prBase}`,
    '',
  ].join('\n'),
);

console.log(`dispatched slot ${slot.slot}: ${task}`);
console.log(`  worktree: ${slot.worktree}`);
console.log(`  branch:   ${slot.branch}`);
console.log(
  `  env:      source ${envFile}  (dev ${slot.devPort}, api ${slot.apiPort}, schema ${slot.dbSchema})`,
);
console.log(
  '  brief:    docs/templates/task-brief.md (owned/forbidden globs, done-command, risk tier)',
);
console.log(`  integrate: bun scripts/merge-queue.ts ${slot.branch}`);
console.log(
  `  pr base:  ${prBase}${stackOn ? ' (stacked: lands after its parent, retargeted to dev on parent merge)' : ''}`,
);
console.log(
  `  open PR:  gh pr create --base ${prBase} --head ${slot.branch} (ready, auto-merge armed when root)`,
);
console.log(
  '  rules:    commit atomically in the worktree; heavy commands via scripts/heavy-gate.ts;',
);
console.log(
  '            never commit on dev/main (guard enforces); dependent follow-ups stack on this branch.',
);
