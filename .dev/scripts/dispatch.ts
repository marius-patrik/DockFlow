/**
 * Worktree-by-default dispatch (.agents/requirements/autonomy.md phase 2): the
 * one entry point a coordinator uses to start an implementation
 * agent. Claims a slot, creates its worktree/branch (always — there
 * is no shared-checkout mode), writes the slot env file into the
 * worktree, and prints the task brief skeleton with the slot facts
 * filled in. Integration is the mirror: .dev/scripts/merge-queue.ts.
 *
 * Usage: bun .dev/scripts/dispatch.ts <task-slug> [--stack-on <branch>]
 *        bun .dev/scripts/dispatch.ts --check --running <n>  (capacity watchdog)
 *
 * Stacked PRs are GitHub's native feature (reaffirmed 2026-12-30):
 * use it as-is, no wrapper tooling. Child PR base = parent branch,
 * merge bottom-up (only roots with base dev are landable/enqueued),
 * GitHub retargets children to dev when the merged parent branch is
 * deleted. Related things stay on the same branch (one related
 * change, atomic commits); a new branch is a new stream or a
 * dependent layer, never a micro-slice.
 *
 * Dependent work stacks (2026-12-28, native GitHub PR stacks):
 * --stack-on <parent-branch> branches off the parent tip and the PR
 * bases on the parent, not dev — stacks on stacks, branches off stack
 * branches, independent streams landing bottom-up. Default for any
 * task that needs unlanded work; dev is only for independent work.
 *
 * Related things belong on the same branch (2026-12-30): a branch
 * is one related change with atomic commits on it, merged when
 * done — not a branch per row, theme, checkbox or micro-slice.
 * Related commits go on the same branch because they are related,
 * full stop; branch count is merge debt.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { admissionDecision } from './admission-decision';
import { classifyBranches } from './classify-branches';
import { wipDecision } from './efficiency-wip-decision';
import { evaluateLoad } from './evaluate-load';
import { parseLoadThresholds } from './parse-load-thresholds';
import { readLoadSample } from './read-load-sample';
import { refillDecision } from './refill-decision';

const root = path.resolve(import.meta.dir, '../..');
/** Unlanded tips + dirty worktrees cap for new production slices.
 * Landing itself is the land-queue daemon merging slice branches
 * into dev serially and pushing dev directly (.agents/AGENTS.md
 * § Landing); admission never keys off a ready-PR pile. */
const WIP_LIMIT = 16;
// Capacity check (2026-12-28 21:23): --check delegates to the
// watchdog — exit 1 with refill assignments while running < cap.
if (process.argv[2] === '--check') {
  const proc = Bun.spawnSync(
    ['bun', '.dev/scripts/capacity-watchdog.ts', '--check', ...process.argv.slice(3)],
    { cwd: root, stdout: 'inherit', stderr: 'inherit' },
  );
  process.exit(proc.exitCode ?? 1);
}
const task = process.argv[2];
const stackAt = process.argv.indexOf('--stack-on');
const stackOn = stackAt >= 0 ? process.argv[stackAt + 1] : undefined;
if (!task || (task.startsWith('-') && task !== '--check') || (stackAt >= 0 && !stackOn)) {
  console.error('usage: bun .dev/scripts/dispatch.ts <task-slug> [--stack-on <parent-branch>]');
  process.exit(2);
}
const prBase = stackOn ?? 'dev';

// Admission (2026-12-28 16:57): production starts while
// batches land; waiting for drain is not a mechanism. Pile size is
// informational. Cap only by load headroom + CI queue depth; every
// slice lands via the land-queue daemon. --check prints the
// admission/refill decision as JSON (hygiene/cron refill check,
// exit 0 admit/refill, 75 wait) without claiming a slot.
const checkOnly = task === '--check';
const slug = checkOnly ? (process.argv[3] ?? 'refill-check') : task;
let admission: ReturnType<typeof admissionDecision>;
{
  const git = (gitArgs: string[]) =>
    Bun.spawnSync(['git', ...gitArgs], { cwd: root, stdout: 'pipe', stderr: 'pipe' })
      .stdout.toString()
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  // Pile count is informational only: cheap unmerged-branch count,
  // no per-branch containment walks (that was dispatch latency).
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
  // WIP follows landing quality, not appetite: first-pass/held from
  // the land queue set 16/10/6 (efficiency.ts wipDecision).
  let queueWip = WIP_LIMIT;
  try {
    const common = git(['rev-parse', '--git-common-dir'])[0] ?? '.git';
    const state = JSON.parse(
      readFileSync(
        `${common.startsWith('/') ? common : `${root}/${common}`}/dockflow-land-queue/state.json`,
        'utf8',
      ),
    ) as { entries: { status: string; heldCount?: number }[] };
    const landed = state.entries.filter((e) => e.status === 'landed');
    const firstPass = landed.length
      ? landed.filter((e) => (e.heldCount ?? 0) === 0).length / landed.length
      : null;
    queueWip = wipDecision({
      firstPassRate: firstPass,
      held: state.entries.filter((e) => e.status === 'held').length,
    }).limit;
  } catch {
    /* no queue state yet: full WIP */
  }
  const wipLimit = Number(process.env.DOCKFLOW_WIP_LIMIT ?? queueWip) || queueWip;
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
  const load = evaluateLoad(readLoadSample(), parseLoadThresholds());
  // CI queue: one sparing REST call; unknown fails open (recorded).
  let ciQueued: number | null =
    process.env.DOCKFLOW_CI_QUEUED === undefined
      ? null
      : Number(process.env.DOCKFLOW_CI_QUEUED) || 0;
  if (ciQueued === null && !process.env.DOCKFLOW_CI_QUEUE_SKIP) {
    const r = Bun.spawnSync(
      ['gh', 'run', 'list', '--status', 'queued', '--limit', '100', '--json', 'databaseId'],
      { cwd: root, stdout: 'pipe', stderr: 'pipe' },
    );
    if (r.exitCode === 0) {
      try {
        ciQueued = (JSON.parse(r.stdout.toString()) as unknown[]).length;
      } catch {
        ciQueued = null;
      }
    }
  }
  const ciQueueLimit = Number(process.env.DOCKFLOW_CI_QUEUE_LIMIT ?? 12) || 12;
  admission = admissionDecision({
    slug,
    loadOk: load.ok,
    loadReasons: load.reasons,
    ciQueued,
    ciQueueLimit,
    tips: tips.length,
    dirty: dirtyCount,
  });
  if (checkOnly) {
    const refill = refillDecision({
      freeSlots: Number(process.env.DOCKFLOW_FREE_SLOTS ?? 1) || 0,
      queuedTasks: Number(process.env.DOCKFLOW_QUEUED_TASKS ?? 1) || 0,
      loadOk: load.ok,
      ciQueued,
      ciQueueLimit,
    });
    console.log(JSON.stringify({ ...admission, ciQueued, ciQueueLimit, refill }));
    process.exit(admission.allowed && refill.refill > 0 ? 0 : 75);
  }
  if (!admission.allowed && !process.env.DOCKFLOW_ALLOW_OVER_LOAD) {
    console.error(`dispatch: wait — ${admission.reason} (pile ${admission.wip} informational)`);
    process.exit(75);
  }
  console.log(`dispatch: ${admission.reason}`);
  // WIP limit (stricter of the two trains): refuse new production
  // work while unlanded tips + dirty worktrees are at the limit.
  // Integration tasks always dispatch.
  // Escape: DOCKFLOW_ALLOW_OVER_WIP=1 (record why in PLAN).
  if (
    !process.env.DOCKFLOW_ALLOW_OVER_WIP &&
    !/land|cleanup|hygiene|merge|sync/.test(slug) &&
    admission.wip >= wipLimit
  ) {
    console.error(
      `dispatch: wait — WIP ${admission.wip} (tips ${tips.length} + dirty ${dirtyCount}) >= limit ${wipLimit}`,
    );
    process.exit(75);
  }
}

// Slot claim always creates the worktree (agent-slot claim defaults
// to --worktree since phase 2; --no-worktree is the explicit opt-out
// for read-only/docs slots and is not offered here).
const proc = Bun.spawn(
  ['bun', '.dev/scripts/agent-slot.ts', 'claim', task, ...(stackOn ? ['--base', stackOn] : [])],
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
    `# Dockflow agent slot ${slot.slot} (${task}) — generated by .dev/scripts/dispatch.ts`,
    `DOCKFLOW_SLOT=${slot.slot}`,
    `DOCKFLOW_TASK=${task}`,
    `DOCKFLOW_BRANCH=${slot.branch}`,
    `DOCKFLOW_DEV_PORT=${slot.devPort}`,
    `DOCKFLOW_API_PORT=${slot.apiPort}`,
    `DOCKFLOW_DB_SCHEMA=${slot.dbSchema}`,
    `DOCKFLOW_SCRATCH=${slot.scratchDir}`,
    'DOCKFLOW_REQUIRE_WORKTREE=1',
    `DOCKFLOW_BATCH=${admission.batch}`,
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
  '  brief:    .agents/templates/task-brief.md (owned/forbidden globs, done-command, risk tier)',
);
console.log(
  stackOn
    ? '  integrate: stacked child — not landable until its parent merges and GitHub retargets this PR to dev; then explicitly enqueue it (bun run land:queue enqueue ' +
        `${slot.branch}) and show queue state. Never auto-merge a child into its parent.`
    : `  integrate: stack root — explicitly enqueue when ready (bun run land:queue enqueue ${slot.branch}) and show queue state (bun run land:queue status); pushed is not queued`,
);
console.log(
  `  pr base:  ${prBase}${stackOn ? ' (native GitHub stack: base = parent branch, merges bottom-up, GitHub retargets to dev after parent merges + branch deleted)' : ' (stack root: dependent follow-ups stack on this branch with --stack-on)'}`,
);
console.log(
  `  open PR:  gh pr create --base ${prBase} --head ${slot.branch} (ready; related commits stay on this branch)`,
);
console.log(
  '  contract: one closable unit; checkpoint commit/report at 30-45m; claim outside PLAN',
);
console.log(
  `  claim:    bun run efficiency claim --owner <percy|annie> --row "<row>" --branch ${slot.branch} --domain <domain> --files <owned,files>`,
);
console.log(
  '  pre-push: bun run preflight -- --push (biome/rules/targeted tests/conflict forecast); slices do not edit PLAN',
);
console.log(
  '  rules:    commit atomically in the worktree; heavy commands via .dev/scripts/heavy-gate.ts;',
);
console.log(
  '            never commit on dev/main (guard enforces); dependent follow-ups stack on this branch.',
);
