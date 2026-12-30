/**
 * Automated integrator land queue (.agents/AGENTS.md § Landing).
 *
 * The batcher used to exist only as a command a coordinator had to
 * remember to run, so ready branches piled up unlanded while every
 * coordinator believed another was integrating. This daemon is the
 * integrator: it discovers pushed, clean, quiet `agent/*` stack
 * tips (and branches explicitly enqueued), claims a batch under a
 * claim lock, merges it serially 3-way in a dedicated
 * `integrator/dev` worktree, runs batch preflight once, pushes
 * `dev` directly, watches the dev CI run, and cleans merged
 * branches/worktrees. A dirty main `dev` checkout never blocks it.
 *
 *   bun run land:queue                 # status
 *   bun run land:queue enqueue <branch...> [--ensure]
 *   bun run land:queue prune <branch...>  # drop held, no-remote entries
 *                                         # an operator verified superseded
 *   bun run land:queue ensure          # start daemon if absent,
 *                                      # respawn if dead/wedged
 *   bun run land:queue watchdog        # respawn only a daemon
 *                                      # that was running here and
 *                                      # died or stopped heartbeating
 *   bun run land:queue daemon [--once] [--interval-ms 15000] [--limit 12]
 *   bun run land:queue stop
 *
 * `.githooks/post-commit` enqueues every pushed slice branch and
 * ensures the daemon, so landing starts when work is committed,
 * not when a coordinator remembers. Singleton daemon lock +
 * per-batch claim lock + the shared integration lock mean two
 * coordinators (or two daemons) cannot land in parallel; stale
 * claims from a dead daemon are requeued. Conflicting or
 * preflight-failing tips are held by exact SHA (a new commit
 * requeues them) while the rest of the batch lands; a failing
 * batch is retried singly so one bad tip never blocks the queue.
 * A migration-number collision is not a hold: the forecast
 * passes it and the merge renumbers the incoming migration
 * block after dev's last migration (migration-renumber.ts).
 * The database requirements checklist merges semantically by
 * checkbox clause with counts recomputed
 * (database-requirements-merge.ts), so keyset/evidence slices
 * appending to the same box land instead of holding. A tip held
 * only on rule-resolved paths (PLAN, append-only union,
 * database checklist, migration renumber) requeues once per dev
 * advance — the resolving mechanism may have just landed — and
 * re-holds against the new head if it still conflicts.
 * Queued/held tips contained in a queued descendant stack are
 * absorbed into it (absorbContained) instead of claiming both.
 * CI on the dev head is checked before every claim: the first
 * job to conclude in failure pauses non-fix landing (fix
 * branches keep claiming); the pause clears only on a fully
 * successful run on the head, or when the red head is
 * superseded and the new head stays inconclusive (cancelled/
 * no run) past the grace window — a failed gh query re-queries
 * next cycle and clears nothing. Status and efficiency metrics
 * run the daemon watchdog, so a dead or wedged daemon respawns
 * between commits, not only at the next post-commit enqueue.
 * External/df/screenshots branches are never touched.
 */
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { acquireIntegrationLock } from './acquire-integration-lock';
import { applyCiObservation } from './apply-ci-observation';
import { claimBatch } from './claim-batch';
import { firstError } from './efficiency';
import { applyCiCheck } from './apply-ci-check';
import { daemonWatchdog } from './daemon-watchdog';
import { emptyState } from './empty-state';
import { enqueueEntries } from './enqueue-entries';
import { git } from './git';
import { isEmptyPreCreated } from './is-empty-pre-created';
import { isRuleResolvedConflictPath } from './is-rule-resolved-conflict-path';
import { landBranches } from './land-branches';
import type {
  CiJobObservation,
  DaemonInfo,
  HeldVerdict,
  QueueEntry,
  QueueState,
} from './land-queue-state';
import { landingRemote } from './landing-remote';
import { landingRoot } from './landing-root';
import { isMigrationCollisionPath } from './migration-renumber';
import { migrationRenumberPlanFor } from './migration-renumber-plan-for';
import { pruneStaleHeld } from './prune-stale-held';
import { requeueRuleResolvedHeld } from './requeue-rule-resolved-held';
import { requeueStaleClaims } from './requeue-stale-claims';
import { selectCiRun } from './select-ci-run';
import { settleEntries } from './settle-entries';
import { sortQueue } from './sort-queue';

export { absorbContained } from './absorb-contained';
export { applyCiCheck } from './apply-ci-check';
export { applyCiObservation } from './apply-ci-observation';
export { claimBatch } from './claim-batch';
export { daemonWatchdog } from './daemon-watchdog';
export { effectivePriority } from './effective-priority';
export { enqueueEntries } from './enqueue-entries';
export { heldConflictFiles } from './held-conflict-files';
export { isEmptyPreCreated } from './is-empty-pre-created';
export type {
  CiCheck,
  CiJobObservation,
  CiRunObservation,
  CiVerdict,
  DaemonInfo,
  HeldVerdict,
  QueueEntry,
  QueueState,
  QueueStatus,
} from './land-queue-state';
import {
  acquireIntegrationLock,
  git,
  isRuleResolvedConflictPath,
  landBranches,
  landingRemote,
  landingRoot,
  migrationRenumberPlanFor,
} from './landing-merge';
import { isMigrationCollisionPath } from './migration-renumber';

export {
  absorbContained,
  applyCiCheck,
  applyCiObservation,
  type CiCheck,
  type CiJobObservation,
  type CiRunObservation,
  type CiVerdict,
  claimBatch,
  type DaemonInfo,
  daemonWatchdog,
  effectivePriority,
  enqueueEntries,
  type HeldVerdict,
  heldConflictFiles,
  isEmptyPreCreated,
  pruneStaleHeld,
  type QueueEntry,
  type QueueState,
  type QueueStatus,
  queuePriority,
  requeueRuleResolvedHeld,
  requeueStaleClaims,
  selectCiRun,
  settleEntries,
  sortQueue,
=======
import { emptyState } from './empty-state';
import { enqueueEntries } from './enqueue-entries';
import { git } from './git';
import { isEmptyPreCreated } from './is-empty-pre-created';
import { landBranches } from './land-branches';
import type { CiJobObservation, HeldVerdict, QueueEntry, QueueState } from './land-queue-state';
import { landingRemote } from './landing-remote';
import { landingRoot } from './landing-root';
import { pruneStaleHeld } from './prune-stale-held';
import { requeueStaleClaims } from './requeue-stale-claims';
import { settleEntries } from './settle-entries';
import { sortQueue } from './sort-queue';

export { applyCiObservation } from './apply-ci-observation';
export { claimBatch } from './claim-batch';
export { enqueueEntries } from './enqueue-entries';
export { isEmptyPreCreated } from './is-empty-pre-created';
export type {
  CiJobObservation,
  CiRunObservation,
  CiVerdict,
  HeldVerdict,
  QueueEntry,
  QueueState,
  QueueStatus,
>>>>>>> theirs
} from './land-queue-state';
export { pruneStaleHeld } from './prune-stale-held';
export { queuePriority } from './queue-priority';
export { requeueStaleClaims } from './requeue-stale-claims';
export { settleEntries } from './settle-entries';
export { requeueRuleResolvedHeld } from './requeue-rule-resolved-held';
export { selectCiRun } from './select-ci-run';
export { sortQueue } from './sort-queue';

// ---------- IO ----------

const root = landingRoot();
const remote = landingRemote();
const args = process.argv.slice(2);
const command = args.find((a) => !a.startsWith('--')) ?? 'status';
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const intervalMs = Number(
  opt('--interval-ms') ?? process.env.DOCKFLOW_LAND_QUEUE_INTERVAL_MS ?? 15_000,
);
const batchLimit = Number(opt('--limit') ?? process.env.DOCKFLOW_LAND_QUEUE_LIMIT ?? 12);
const quietMs = Number(process.env.DOCKFLOW_LAND_QUEUE_QUIET_MS ?? 120_000);

function log(message: string): void {
  console.log(`land-queue ${new Date().toISOString()} ${message}`);
}

async function stateDir(): Promise<string> {
  if (process.env.DOCKFLOW_LAND_QUEUE_DIR) return process.env.DOCKFLOW_LAND_QUEUE_DIR;
  const common = (await git(['rev-parse', '--git-common-dir'], root)).out.trim();
  const commonAbs = path.isAbsolute(common) ? common : path.resolve(root, common);
  return path.join(commonAbs, 'dockflow-land-queue');
}

const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function withStateLock<T>(dir: string, fn: () => Promise<T> | T): Promise<T> {
  mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, 'state.lock');
  const deadline = Date.now() + 30_000;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      try {
        if (Date.now() - statSync(lock).mtimeMs > 60_000)
          rmSync(lock, { recursive: true, force: true });
      } catch {
        /* vanished; retry */
      }
      if (Date.now() > deadline) throw new Error('land-queue: state lock timeout');
      await Bun.sleep(100);
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

function readState(dir: string): QueueState {
  const file = path.join(dir, 'state.json');
  if (!existsSync(file)) return emptyState();
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as QueueState;
  } catch {
    return emptyState();
  }
}

function writeState(dir: string, state: QueueState): void {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'state.json');
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(tmp, file);
}

async function updateState(dir: string, fn: (s: QueueState) => QueueState): Promise<QueueState> {
  return withStateLock(dir, () => {
    const next = fn(readState(dir));
    writeState(dir, next);
    return next;
  });
}

function daemonInfo(dir: string): (DaemonInfo & { token?: string }) | null {
  const file = path.join(dir, 'daemon.json');
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as {
      pid: number;
      heartbeatAt?: string;
      intervalMs?: number;
      token?: string;
    };
    return { ...parsed, alive: pidAlive(parsed.pid) };
  } catch {
    return null;
  }
}

const heartbeatStaleMs = () => Number(process.env.DOCKFLOW_LAND_QUEUE_HEARTBEAT_STALE_MS ?? 90_000);

async function integratorWorktree(): Promise<string> {
  if (process.env.DOCKFLOW_LAND_QUEUE_WORKTREE) return process.env.DOCKFLOW_LAND_QUEUE_WORKTREE;
  // Derive from the git common dir (main checkout), not the script
  // location: the daemon may run from any worktree, and the
  // integrator worktree is always the main checkout's sibling.
  const common = (await git(['rev-parse', '--git-common-dir'], root)).out.trim();
  const commonAbs = path.isAbsolute(common) ? common : path.resolve(root, common);
  const mainRoot = path.dirname(commonAbs);
  return path.join(path.dirname(mainRoot), 'dockflow-wt', 'integrator');
}

async function ensureIntegrator(): Promise<string> {
  const dir = await integratorWorktree();
  if (!existsSync(dir)) {
    mkdirSync(path.dirname(dir), { recursive: true });
    const branchExists =
      (await git(['rev-parse', '--verify', '--quiet', 'refs/heads/integrator/dev'], root)).code ===
      0;
    const added = branchExists
      ? await git(['worktree', 'add', dir, 'integrator/dev'], root)
      : await git(['worktree', 'add', '-b', 'integrator/dev', dir, `${remote}/dev`], root);
    if (added.code !== 0)
      throw new Error(`integrator worktree add failed: ${added.out.slice(-400)}`);
  }
  for (const name of ['node_modules', '.env']) {
    const target = path.join(root, name);
    const link = path.join(dir, name);
    if (existsSync(target) && !existsSync(link)) {
      try {
        symlinkSync(target, link);
      } catch {
        /* preflight resolves via common dir */
      }
    }
  }
  const current = (await git(['branch', '--show-current'], dir)).out.trim();
  if (current !== 'integrator/dev')
    throw new Error(`integrator worktree on ${current || 'detached'}, not integrator/dev`);
  const dirty = (await git(['status', '--porcelain'], dir)).out.trim();
  if (dirty) throw new Error(`integrator worktree dirty, waiting: ${dirty.split('\n')[0]}`);
  return dir;
}

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Back to queued with the hold reason cleared (key omitted, not undefined). */
const queuedWithoutReason = (e: QueueEntry): QueueEntry => {
  const next: QueueEntry = { ...e, status: 'queued' };
  delete next.reason;
  return next;
};

const isCandidate = (b: string) =>
  b.startsWith('agent/') &&
  !b.startsWith('agent/land-batch-') &&
  b !== 'agent/land-queue-daemon-held';

/**
 * Containment among queue tips for absorbContained: branch ->
 * branches whose tips contain it. One rev-list per distinct tip
 * (reachability set), not a merge-base per pair.
 */
async function ancestryAmong(
  tips: { branch: string; sha: string }[],
): Promise<Map<string, string[]>> {
  const bySha = new Map<string, string[]>();
  for (const tip of tips) bySha.set(tip.sha, [...(bySha.get(tip.sha) ?? []), tip.branch]);
  const reachable = new Map<string, Set<string>>();
  await Promise.all(
    [...bySha.keys()].map(async (sha) => {
      const { code, out } = await git(['rev-list', sha], root);
      reachable.set(sha, code === 0 ? new Set(lines(out)) : new Set([sha]));
    }),
  );
  const ancestry = new Map<string, string[]>();
  for (const tip of tips) {
    const containers: string[] = [];
    for (const [sha, branches] of bySha) {
      if (reachable.get(sha)?.has(tip.sha))
        containers.push(...branches.filter((b) => b !== tip.branch));
    }
    if (containers.length > 0) ancestry.set(tip.branch, containers);
  }
  return ancestry;
}

const queueTips = (state: QueueState) =>
  state.entries
    .filter((e) => e.status === 'queued' || e.status === 'held' || e.status === 'claimed')
    .map((e) => ({ branch: e.branch, sha: e.sha }));

async function worktreeMap(): Promise<Map<string, string>> {
  const { out } = await git(['worktree', 'list', '--porcelain'], root);
  const map = new Map<string, string>();
  let wt = '';
  for (const line of out.split('\n')) {
    if (line.startsWith('worktree ')) wt = line.slice(9);
    if (line.startsWith('branch refs/heads/')) map.set(line.slice(18), wt);
  }
  return map;
}

async function discover(): Promise<{ branch: string; sha: string; explicit: boolean }[]> {
  await git(
    ['fetch', '--prune', remote, 'dev', '+refs/heads/agent/*:refs/remotes/origin/agent/*'],
    root,
  );
  // One ref scan with sha+tip time; parallel dirty checks. The old
  // serial per-branch rev-parse/rev-list/log/status walk made a
  // daemon cycle take minutes under load, starving landing.
  const refLines = lines(
    (
      await git(
        [
          'for-each-ref',
          'refs/heads/agent',
          `refs/remotes/${remote}/agent`,
          '--format=%(refname)%09%(objectname)%09%(committerdate:unix)',
        ],
        root,
      )
    ).out,
  );
  const local = new Map<string, string>();
  const remoteRefs = new Map<string, { sha: string; tipMs: number }>();
  for (const line of refLines) {
    const [ref, sha, unix] = line.split('\t');
    if (!ref || !sha) continue;
    if (ref.startsWith('refs/heads/')) local.set(ref.slice(11), sha);
    else if (ref.startsWith(`refs/remotes/${remote}/`))
      remoteRefs.set(ref.slice(13 + remote.length), {
        sha,
        tipMs: (Number(unix) || 0) * 1000,
      });
  }
  const wts = await worktreeMap();
  const names = [...remoteRefs.keys()].filter(isCandidate);
  const checked = await Promise.all(
    names.map(async (branch) => {
      const remoteRef = remoteRefs.get(branch);
      if (!remoteRef) return null;
      const localSha = local.get(branch);
      if (localSha && localSha !== remoteRef.sha) return null;
      if (Date.now() - remoteRef.tipMs < quietMs) return null;
      const dir = wts.get(branch);
      if (dir && (await git(['status', '--porcelain'], dir)).out.trim()) return null;
      const ahead = Number(
        (await git(['rev-list', '--count', `${remote}/dev..${remoteRef.sha}`], root)).out.trim(),
      );
      return ahead ? { branch, sha: remoteRef.sha, explicit: false } : null;
    }),
  );
  const candidates = checked.filter((c) => c !== null);
  const contained = await Promise.all(
    candidates.map(async (candidate) => {
      const checks = await Promise.all(
        candidates
          .filter((other) => other.branch !== candidate.branch)
          .map(
            async (other) =>
              (await git(['merge-base', '--is-ancestor', candidate.sha, other.sha], root)).code ===
              0,
          ),
      );
      return checks.some(Boolean);
    }),
  );
  return candidates.filter((_, i) => !contained[i]);
}

/**
 * Verdicts for held entries whose remote branch no longer exists
 * (caller fetched with --prune first): 'landed' when the held tip
 * is a dev ancestor, 'superseded' when every held commit is
 * patch-equivalent to a dev commit (`git cherry` all '-') or
 * merging the tip into dev yields dev's exact tree. Anything else
 * — remote branch present, unknown object, unproven commits —
 * keeps its hold; judgement-superseded entries go through the
 * explicit `prune` command.
 */
async function staleHeldVerdicts(state: QueueState): Promise<Map<string, HeldVerdict>> {
  const verdicts = new Map<string, HeldVerdict>();
  const devTree = (await git(['rev-parse', `${remote}/dev^{tree}`], root)).out.trim();
  for (const entry of state.entries) {
    if (entry.status !== 'held') continue;
    const remoteSha = (
      await git(
        ['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${entry.branch}`],
        root,
      )
    ).out.trim();
    if (remoteSha) continue;
    if ((await git(['merge-base', '--is-ancestor', entry.sha, `${remote}/dev`], root)).code === 0) {
      verdicts.set(entry.branch, 'landed');
      continue;
    }
    const cherry = await git(['cherry', `${remote}/dev`, entry.sha], root);
    const cherryLines = lines(cherry.out);
    if (
      cherry.code === 0 &&
      cherryLines.length > 0 &&
      cherryLines.every((l) => l.startsWith('-'))
    ) {
      verdicts.set(entry.branch, 'superseded');
      continue;
    }
    const mergeTree = await git(['merge-tree', '--write-tree', `${remote}/dev`, entry.sha], root);
    if (mergeTree.code === 0 && mergeTree.out.trim().split('\n')[0] === devTree) {
      verdicts.set(entry.branch, 'superseded');
    }
  }
  return verdicts;
}

/** Prune provably-stale held entries; returns how many went. */
async function pruneHeld(dir: string): Promise<number> {
  const verdicts = await staleHeldVerdicts(readState(dir));
  if (verdicts.size === 0) return 0;
  const { pruned } = await withStateLock(dir, () => {
    const result = pruneStaleHeld(readState(dir), verdicts);
    writeState(dir, result.state);
    return result;
  });
  if (pruned.length > 0) {
    log(
      `pruned ${pruned.length} stale held entr${pruned.length === 1 ? 'y' : 'ies'}: ${pruned
        .map((p) => `${p.branch} (${p.verdict})`)
        .join(', ')}`,
    );
  }
  return pruned.length;
}

async function cleanupMerged(queueDir: string): Promise<void> {
  const merged = lines(
    (await git(['branch', '--merged', `${remote}/dev`, '--format=%(refname:short)'], root)).out,
  ).filter(isCandidate);
  const remoteMerged = lines(
    (await git(['branch', '-r', '--merged', `${remote}/dev`, '--format=%(refname:short)'], root))
      .out,
  )
    .map((b) => b.replace(new RegExp(`^${remote}/`), ''))
    .filter(isCandidate);
  const wts = await worktreeMap();
  const devSha = (await git(['rev-parse', `${remote}/dev`], root)).out.trim();
  const firstParentDev = new Set(
    lines((await git(['rev-list', '--first-parent', `${remote}/dev`], root)).out),
  );
  const queueLanded = new Set(
    readState(queueDir)
      .entries.filter((e) => e.status === 'landed')
      .map((e) => e.branch),
  );
  const remoteDelete: string[] = [];
  for (const branch of [...new Set([...merged, ...remoteMerged])]) {
    const worktree = wts.get(branch);
    const shas = [
      (await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root)).out.trim(),
      (
        await git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${branch}`], root)
      ).out.trim(),
    ].filter(Boolean);
    if (
      isEmptyPreCreated({
        shas: [...new Set(shas)],
        devSha,
        firstParentDev,
        hasWorktree: Boolean(worktree),
        queueLanded: queueLanded.has(branch),
      })
    ) {
      continue; // clean empty slot awaiting its agent, not merged work
    }
    const dir = worktree;
    if (dir) {
      if (path.resolve(dir) === path.resolve(process.cwd())) continue; // daemon's own tree
      if ((await git(['status', '--porcelain'], dir)).out.trim()) continue;
      if ((await git(['worktree', 'remove', dir], root)).code !== 0) continue;
    }
    await git(['branch', '-D', branch], root);
    remoteDelete.push(branch);
  }
  if (remoteDelete.length > 0) {
    const pushed = await git(
      ['push', remote, ...remoteDelete.map((b) => `:refs/heads/${b}`)],
      root,
    );
    log(
      `cleanup: removed ${remoteDelete.length} merged branch(es) (${remoteDelete.join(', ')}); remote delete ${pushed.code === 0 ? 'sent' : 'failed, retry next cycle'}`,
    );
  }
}

async function batchPreflight(dir: string): Promise<string | null> {
  // Auto-biome on the merged integrator tree: formatting is mechanical,
  // never a reason to hold a slice for a human/agent fix-forward round.
  const env = { ...process.env, DOCKFLOW_INTEGRATOR: '1' };
  const fix = Bun.spawn(['bun', 'run', 'preflight', '--', '--base', `${remote}/dev`, '--fix'], {
    cwd: dir,
    stdout: 'pipe',
    stderr: 'pipe',
    env,
  });
  const fixOut = (await new Response(fix.stdout).text()) + (await new Response(fix.stderr).text());
  const dirty = (await git(['status', '--porcelain'], dir)).out.trim();
  if (dirty) {
    await git(['add', '-A'], dir);
    const committed = await git(
      [
        '-c',
        'user.name=Dockflow Integrator',
        '-c',
        'user.email=integrator@localhost',
        'commit',
        '-m',
        'style: biome auto-fix landed batch',
      ],
      dir,
    );
    if (committed.code !== 0) return `auto-biome commit failed: ${firstError(committed.out)}`;
    log('auto-biome fixes committed on integrator batch');
  }
  if ((await fix.exited) !== 0) {
    const check = Bun.spawn(['bun', 'run', 'preflight', '--', '--base', `${remote}/dev`], {
      cwd: dir,
      stdout: 'pipe',
      stderr: 'pipe',
      env,
    });
    const out =
      (await new Response(check.stdout).text()) + (await new Response(check.stderr).text());
    return (await check.exited) === 0
      ? null
      : `batch preflight failed: ${firstError(out)}\n${out.slice(-2000)}`;
  }
  void fixOut;
  return null;
}

/** Parallel conflict forecast; serial merge only for clean tips. */
async function forecastClaimed(
  claimed: QueueEntry[],
): Promise<{ clean: QueueEntry[]; held: { branch: string; reason: string }[] }> {
  const verdicts = await Promise.all(
    claimed.map(async (entry) => {
      const result = await git(['merge-tree', '--write-tree', `${remote}/dev`, entry.sha], root);
      const conflictFiles = [...result.out.matchAll(/^CONFLICT \([^)]+\): .*? in (.+)$/gm)].map(
        (m) => m[1] ?? '',
      );
      // Migration-number collisions conflict only in the journal
      // and colliding snapshots; the merge renumbers the incoming
      // block mechanically, so a covered plan forecasts clean.
      const renumber =
        conflictFiles.length > 0 && conflictFiles.some((f) => isMigrationCollisionPath(f))
          ? await migrationRenumberPlanFor(root, `${remote}/dev`, entry.sha)
          : null;
      // Rule-resolved paths (PLAN, requests union, database
      // checklist clauses) forecast clean; migration collisions
      // only with a renumber plan covering them.
      const ruleResolvedOnly =
        conflictFiles.length > 0 &&
        conflictFiles.every(
          (f) =>
            isRuleResolvedConflictPath(f) && (!isMigrationCollisionPath(f) || renumber !== null),
        );
      return { entry, ok: result.code === 0 || ruleResolvedOnly, out: result.out, conflictFiles };
    }),
  );
  return {
    clean: verdicts.filter((v) => v.ok).map((v) => v.entry),
    held: verdicts
      .filter((v) => !v.ok)
      .map((v) => ({
        branch: v.entry.branch,
        // Every conflict file, one per line: the requeue rule
        // reads them back (heldConflictFiles), so a multi-file
        // hold never looks like a database-only hold.
        reason:
          v.conflictFiles.length > 0
            ? `conflict forecast: ${v.conflictFiles.map((f) => `Merge conflict in ${f}`).join('\n')}`
            : `conflict forecast: ${firstError(v.out)}`,
      })),
  };
}

async function landClaimed(dir: string, claimedInput: QueueEntry[]): Promise<void> {
  let claimed = claimedInput;
  const integrator = await ensureIntegrator();
  const release = acquireIntegrationLock();
  if (!release) {
    log('integration lock held by a manual land; requeueing batch');
    await updateState(dir, (s) =>
      settleEntries(
        s,
        [],
        claimed.map((e) => ({ branch: e.branch, reason: 'integration lock busy' })),
        undefined,
      ),
    );
    // Busy is transient, not a hold: put them straight back to queued.
    await updateState(dir, (s) => ({
      ...s,
      entries: s.entries.map((e) =>
        e.reason === 'integration lock busy' ? queuedWithoutReason(e) : e,
      ),
    }));
    return;
  }
  try {
    // Remote-only branches (another coordinator's) get a local ref
    // at the claimed SHA so the 3-way merge has something to merge.
    for (const entry of claimed) {
      const local = await git(
        ['rev-parse', '--verify', '--quiet', `refs/heads/${entry.branch}`],
        root,
      );
      if (local.code !== 0) await git(['branch', entry.branch, entry.sha], root);
    }
    const forecast = await forecastClaimed(claimed);
    if (forecast.held.length > 0) {
      log(
        `parallel forecast held ${forecast.held.length}: ${forecast.held.map((h) => h.branch).join(', ')}`,
      );
      const heldDevSha =
        (await git(['rev-parse', '--verify', '--quiet', `${remote}/dev`], root)).out.trim() ||
        undefined;
      await updateState(dir, (s) => settleEntries(s, [], forecast.held, heldDevSha));
    }
    claimed = forecast.clean;
    if (claimed.length === 0) return;
    const attempt = async (branches: string[]) =>
      landBranches({
        root: integrator,
        remote,
        branches,
        skipVerify: false,
        targetBranch: 'integrator/dev',
        log: (m) => log(m),
        beforePush: batchPreflight,
      });
    const resetIntegrator = async () => {
      await git(['fetch', remote, 'dev'], integrator);
      await git(['reset', '--hard', `${remote}/dev`], integrator);
    };
    let result = await attempt(claimed.map((e) => e.branch));
    const landed: string[] = [...result.landed];
    const held = result.held.map((h) => ({
      branch: h.branch,
      reason: `conflicts: ${h.conflictFiles.join(', ')}`,
    }));
    if (result.error && claimed.length > 1) {
      log(`batch failed (${result.error.slice(0, 200)}); isolating singly`);
      await resetIntegrator();
      landed.length = 0;
      held.length = 0;
      for (const entry of claimed) {
        const single = await attempt([entry.branch]);
        if (single.error) {
          held.push({ branch: entry.branch, reason: firstError(single.error) });
          await resetIntegrator();
        } else {
          landed.push(...single.landed);
          held.push(
            ...single.held.map((h) => ({
              branch: h.branch,
              reason: `conflicts: ${h.conflictFiles.join(', ')}`,
            })),
          );
        }
      }
      result = { landed, held: [], pushed: landed.length > 0, error: null };
    } else if (result.error) {
      for (const entry of claimed)
        held.push({ branch: entry.branch, reason: firstError(result.error) });
      await resetIntegrator();
      landed.length = 0;
    }
    const devSha = (await git(['rev-parse', `${remote}/dev`], root)).out.trim() || undefined;
    await updateState(dir, (s) => settleEntries(s, landed, held, devSha));
    log(
      `batch settled: landed ${landed.length} (${landed.join(', ') || 'none'}), held ${held.length}, dev ${devSha?.slice(0, 9) ?? 'unknown'}`,
    );
  } finally {
    release();
  }
}

/** gh query outcome: failure is distinct from an empty result. */
async function ghJson(args: string[]): Promise<{ ok: boolean; value: unknown }> {
  const proc = Bun.spawn(['gh', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const out = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) return { ok: false, value: null };
  try {
    return { ok: true, value: JSON.parse(out) as unknown };
  } catch {
    return { ok: false, value: null };
  }
}

/**
 * Watch CI on the dev head and fold it into the pause state
 * (applyCiCheck for the exact semantics): any job concluding in
 * failure pauses non-fix landing immediately, even while the run
 * is still in progress; only a fully successful run on the head
 * — or a superseded red head whose replacement stays
 * inconclusive past the grace window — unpauses. Cancelled/
 * no-run heads re-query next cycle; a failed gh query clears
 * nothing and starts no grace. Runs before claiming each cycle,
 * so a newly red head blocks the next batch.
 */
async function checkCi(dir: string): Promise<void> {
  const headSha = (
    await git(['rev-parse', '--verify', '--quiet', `${remote}/dev`], root)
  ).out.trim();
  const sha = headSha || readState(dir).lastDevSha;
  if (!sha) return;
  const graceMs = Number(process.env.DOCKFLOW_LAND_QUEUE_CI_INCONCLUSIVE_GRACE_MS ?? 600_000);
  const fold = async (check: Parameters<typeof applyCiCheck>[2]) => {
    let transition = '';
    await updateState(dir, (s) => {
      const result = applyCiCheck(s, sha, check, new Date().toISOString(), graceMs);
      if (result.verdict === 'red' && s.ciRedSha !== sha) {
        const failed =
          result.failedJobs.length > 0 ? ` (failed: ${result.failedJobs.join(', ')})` : '';
        transition = `CI RED on dev ${sha.slice(0, 9)}${failed}; non-fix landing paused, fix branches first`;
      } else if (result.verdict === 'green' && s.ciRedSha) {
        transition = `CI green on dev ${sha.slice(0, 9)}; queue unpaused`;
      } else if (result.verdict === 'superseded') {
        transition = `CI inconclusive on dev ${sha.slice(0, 9)} past grace; superseded red ${s.ciRedSha?.slice(0, 9)} cleared, queue unpaused`;
      } else if (result.verdict === 'inconclusive' && s.ciInconclusiveSha !== sha && s.ciRedSha) {
        transition = `CI inconclusive on dev ${sha.slice(0, 9)} (cancelled/no run); pause stands, re-querying`;
      } else if (result.verdict === 'query-failed' && s.ciRedSha) {
        transition = `CI query failed for dev ${sha.slice(0, 9)}; pause stands, re-querying next cycle`;
      }
      return result.state;
    });
    if (transition) log(transition);
  };
  // Filter to CI server-side: unfiltered lists flood with per-PR
  // "Update PR branches" runs on the same head, hiding the CI run
  // past the limit and pinning landing on a superseded red head.
  const runsResult = await ghJson([
    'run',
    'list',
    '--branch',
    'dev',
    '--commit',
    sha,
    '--workflow',
    'CI',
    '--limit',
    '5',
    '--json',
    'workflowName,status,conclusion,databaseId',
  ]);
  if (!runsResult.ok || !Array.isArray(runsResult.value)) {
    await fold({ kind: 'query-failed' });
    return;
  }
  const runs = runsResult.value as {
    workflowName: string;
    status: string;
    conclusion: string;
    databaseId: number;
  }[];
  const ci = selectCiRun(runs.map((r) => ({ ...r, conclusion: r.conclusion || null })));
  if (!ci) {
    await fold({ kind: 'no-run' });
    return;
  }
  let jobs: CiJobObservation[] = [];
  if (!(ci.status === 'completed' && ci.conclusion === 'success')) {
    const view = await ghJson(['run', 'view', String(ci.databaseId), '--json', 'jobs']);
    const viewJobs = (view.value as { jobs?: unknown } | null)?.jobs;
    if (!view.ok || !Array.isArray(viewJobs)) {
      // A completed failed run is red on its own; anything else
      // needs its jobs to prove no job failed, so re-query.
      if (ci.status === 'completed' && ci.conclusion === 'failure') {
        await fold({
          kind: 'run',
          run: { status: ci.status, conclusion: ci.conclusion, jobs: [] },
        });
      } else {
        await fold({ kind: 'query-failed' });
      }
      return;
    }
    jobs = (viewJobs as { name?: unknown; status?: unknown; conclusion?: unknown }[]).map(
      (job) => ({
        name: typeof job.name === 'string' ? job.name : 'unknown job',
        status: typeof job.status === 'string' ? job.status : '',
        conclusion: typeof job.conclusion === 'string' && job.conclusion ? job.conclusion : null,
      }),
    );
  }
  await fold({ kind: 'run', run: { status: ci.status, conclusion: ci.conclusion, jobs } });
}

async function cycle(dir: string): Promise<void> {
  await updateState(dir, (s) => requeueStaleClaims(s, pidAlive));
  // Holds caused by a missing local ref (remote-only branch) are
  // transient tooling failures, not conflicts: retry them.
  await updateState(dir, (s) => ({
    ...s,
    entries: s.entries.map((e) =>
      e.status === 'held' && e.reason?.includes('not something we can merge')
        ? queuedWithoutReason(e)
        : e,
    ),
  }));
  await cleanupMerged(dir);
  const discovered = await discover();
  await pruneHeld(dir);
  // Rule-resolved holds retry once per dev advance (the
  // resolving mechanism may have landed with it).
  const devSha = (
    await git(['rev-parse', '--verify', '--quiet', `${remote}/dev`], root)
  ).out.trim();
  if (devSha) {
    const { requeued } = await withStateLock(dir, () => {
      const result = requeueRuleResolvedHeld(readState(dir), devSha, isRuleResolvedConflictPath);
      writeState(dir, result.state);
      return result;
    });
    if (requeued.length > 0)
      log(
        `requeued ${requeued.length} rule-resolved held tip(s) on dev ${devSha.slice(0, 9)}: ${requeued.join(', ')}`,
      );
  }
  const ancestry = await ancestryAmong([...queueTips(readState(dir)), ...discovered]);
  if (discovered.length > 0) {
    await updateState(dir, (s) => enqueueEntries(s, discovered, undefined, ancestry));
  }
  await checkCi(dir);
  const claimId = randomUUID();
  const { claimed, absorbed } = await withStateLock(dir, () => {
    const before = readState(dir);
    const result = claimBatch(before, claimId, process.pid, batchLimit, undefined, ancestry);
    writeState(dir, result.state);
    const kept = new Set(result.state.entries.map((e) => e.branch));
    return {
      claimed: result.claimed,
      absorbed: before.entries.filter((e) => !kept.has(e.branch)).map((e) => e.branch),
    };
  });
  if (absorbed.length > 0)
    log(
      `absorbed ${absorbed.length} contained tip(s) into descendant stack: ${absorbed.join(', ')}`,
    );
  if (claimed.length === 0) {
    const state = readState(dir);
    const counts = state.entries.reduce<Record<string, number>>((acc, e) => {
      acc[e.status] = (acc[e.status] ?? 0) + 1;
      return acc;
    }, {});
    log(
      `idle: queue ${JSON.stringify(counts)}${state.ciRedSha ? ` ciRed=${state.ciRedSha.slice(0, 9)}` : ''}`,
    );
    return;
  }
  log(`claimed batch ${claimId.slice(0, 8)}: ${claimed.map((e) => e.branch).join(', ')}`);
  await landClaimed(dir, claimed);
  await cleanupMerged(dir);
}

function scriptHash(): string {
  // Hash the modules the daemon actually runs, not just this
  // file: a landing-merge/migration-renumber change landing on
  // dev must restart the daemon onto the new code too.
  const hash = createHash('sha256');
  for (const name of [
    'land-queue.ts',
    'land-queue-state.ts',
    'landing-merge.ts',
    'database-requirements-merge.ts',
    'merge-file.ts',
    'migration-renumber.ts',
    'todo-table.ts',
    'efficiency.ts',
  ]) {
    const file = path.join(path.dirname(import.meta.path), name);
    if (existsSync(file)) hash.update(readFileSync(file));
  }
  return hash.digest('hex');
}

async function daemon(dir: string): Promise<number> {
  mkdirSync(dir, { recursive: true });
  const existing = daemonInfo(dir);
  if (
    existing?.alive &&
    existing.pid !== process.pid &&
    daemonWatchdog(existing, Date.now(), heartbeatStaleMs()) === 'healthy'
  ) {
    log(`daemon already running pid ${existing.pid}`);
    return 0;
  }
  if (existing?.alive && existing.pid !== process.pid)
    log(`taking over from wedged daemon pid ${existing.pid} (stale heartbeat)`);
  const token = randomUUID();
  const writeDaemon = () => {
    // A watchdog takeover owns daemon.json now: stop heartbeating
    // so the new daemon's liveness is the one on record, and exit
    // between cycles below instead of landing in parallel.
    if (daemonInfo(dir)?.token !== token) return;
    writeFileSync(
      path.join(dir, 'daemon.json'),
      `${JSON.stringify({ pid: process.pid, heartbeatAt: new Date().toISOString(), intervalMs, token })}\n`,
    );
  };
  writeFileSync(
    path.join(dir, 'daemon.json'),
    `${JSON.stringify({ pid: process.pid, heartbeatAt: new Date().toISOString(), intervalMs, token })}\n`,
  );
  const heartbeat = setInterval(writeDaemon, Math.max(1000, intervalMs));
  const startHash = scriptHash();
  log(`daemon started pid ${process.pid}, interval ${intervalMs}ms, limit ${batchLimit}`);
  try {
    for (;;) {
      try {
        await cycle(dir);
      } catch (error) {
        log(
          `cycle error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
        );
      }
      if (args.includes('--once')) return 0;
      if (daemonInfo(dir)?.token !== token) {
        log('daemon superseded by watchdog takeover; exiting');
        return 0;
      }
      if (scriptHash() !== startHash) {
        log('land-queue script changed; restarting daemon on new code');
        clearInterval(heartbeat);
        rmSync(path.join(dir, 'daemon.json'), { force: true });
        await ensureDaemon(dir);
        return 0;
      }
      await Bun.sleep(intervalMs);
    }
  } finally {
    clearInterval(heartbeat);
  }
}

/** True when /proc proves the pid is a land-queue daemon. */
function pidIsLandQueueDaemon(pid: number): boolean | null {
  try {
    const cmdline = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
    return cmdline.includes('land-queue') && cmdline.includes('daemon');
  } catch {
    return null; // no /proc (or pid gone): identity unproven
  }
}

async function spawnDaemon(dir: string, say: (m: string) => void = log): Promise<void> {
  mkdirSync(dir, { recursive: true });
  const logFd = openSync(path.join(dir, 'daemon.log'), 'a');
  const integrator = await integratorWorktree();
  const script = existsSync(path.join(integrator, '.dev/scripts/land-queue.ts'))
    ? path.join(integrator, '.dev/scripts/land-queue.ts')
    : import.meta.path;
  const child = spawn('bun', [script, 'daemon'], {
    cwd: existsSync(integrator) ? integrator : root,
    detached: true,
    stdio: ['ignore', logFd, logFd],
    env: process.env,
  });
  child.unref();
  say(`daemon spawned pid ${child.pid}, log ${path.join(dir, 'daemon.log')}`);
}

/**
 * Ensure a daemon: first-start when absent, leave a healthy one
 * alone, respawn a dead one, and take over from a wedged one
 * (alive pid, stale heartbeat). A wedged pid is signalled only
 * when /proc proves it is a land-queue daemon — a reused pid is
 * never killed; the new daemon's takeover token supersedes it
 * either way. With `watchdogOnly`, an absent daemon stays absent
 * (status/metrics respawn, they do not first-start).
 */
async function ensureDaemon(dir: string, watchdogOnly = false): Promise<void> {
  // Watchdog runs inside status/metrics output: keep stdout clean.
  const say = watchdogOnly ? (m: string) => console.error(`land-queue ${m}`) : log;
  const existing = daemonInfo(dir);
  const verdict = daemonWatchdog(existing, Date.now(), heartbeatStaleMs());
  if (verdict === 'healthy') {
    if (!watchdogOnly) log(`daemon already running pid ${existing?.pid}`);
    return;
  }
  if (verdict === 'absent' && watchdogOnly) return;
  if (verdict === 'dead') say(`daemon pid ${existing?.pid} dead; respawning`);
  if (verdict === 'stale-heartbeat' && existing) {
    say(
      `daemon pid ${existing.pid} heartbeat stale since ${existing.heartbeatAt ?? 'unknown'}; respawning`,
    );
    if (pidIsLandQueueDaemon(existing.pid)) {
      try {
        process.kill(existing.pid, 'SIGTERM');
      } catch {
        /* died between probe and signal */
      }
      for (let i = 0; i < 20 && pidAlive(existing.pid); i++) await Bun.sleep(100);
      if (pidAlive(existing.pid) && pidIsLandQueueDaemon(existing.pid)) {
        try {
          process.kill(existing.pid, 'SIGKILL');
        } catch {
          /* died between probe and signal */
        }
      }
    }
  }
  await spawnDaemon(dir, say);
}

async function pruneCommand(dir: string): Promise<number> {
  // Operator-verified superseded: judgement the daemon cannot
  // prove from git (equivalent work landed in different form).
  // Still guarded: only held entries whose remote branch is gone.
  const branches = args.filter((a) => !a.startsWith('--') && a !== 'prune');
  await git(
    ['fetch', '--prune', remote, 'dev', '+refs/heads/agent/*:refs/remotes/origin/agent/*'],
    root,
  );
  const state = readState(dir);
  const verdicts = new Map<string, HeldVerdict>();
  for (const branch of branches) {
    const entry = state.entries.find((e) => e.branch === branch);
    const remoteSha = (
      await git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${branch}`], root)
    ).out.trim();
    if (entry?.status === 'held' && !remoteSha) verdicts.set(branch, 'superseded');
    else
      log(
        `prune kept ${branch}: ${entry ? `status ${entry.status}` : 'not in queue'}${remoteSha ? ', remote branch exists' : ''}`,
      );
  }
  const { pruned } = await withStateLock(dir, () => {
    const result = pruneStaleHeld(readState(dir), verdicts);
    writeState(dir, result.state);
    return result;
  });
  log(`pruned ${pruned.map((p) => p.branch).join(', ') || 'nothing'}`);
  return 0;
}

async function enqueueCommand(dir: string): Promise<number> {
  const branches = args.filter((a) => !a.startsWith('--') && a !== 'enqueue');
  const incoming: { branch: string; sha: string; explicit: boolean }[] = [];
  for (const branch of branches) {
    if (!isCandidate(branch)) continue;
    const sha =
      (await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root)).out.trim() ||
      (
        await git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${branch}`], root)
      ).out.trim();
    if (sha) incoming.push({ branch, sha, explicit: true });
  }
  if (incoming.length > 0) {
    const ancestry = await ancestryAmong([...queueTips(readState(dir)), ...incoming]);
    await updateState(dir, (s) => enqueueEntries(s, incoming, undefined, ancestry));
  }
  log(`enqueued ${incoming.map((i) => i.branch).join(', ') || 'nothing'}`);
  if (args.includes('--ensure')) await ensureDaemon(dir);
  return 0;
}

async function main(): Promise<number> {
  const dir = await stateDir();
  if (command === 'daemon') return daemon(dir);
  if (command === 'ensure') {
    await ensureDaemon(dir);
    return 0;
  }
  if (command === 'watchdog') {
    await ensureDaemon(dir, true);
    return 0;
  }
  if (command === 'stop') {
    const info = daemonInfo(dir);
    if (info?.alive) process.kill(info.pid, 'SIGTERM');
    rmSync(path.join(dir, 'daemon.json'), { force: true });
    log(info?.alive ? `daemon pid ${info.pid} stopped` : 'daemon not running');
    return 0;
  }
  if (command === 'prune') return pruneCommand(dir);
  if (command === 'enqueue') return enqueueCommand(dir);
  // Status is a watchdog point: a dead/wedged daemon respawns
  // here between commits; --no-ensure keeps status read-only.
  if (!args.includes('--no-ensure')) await ensureDaemon(dir, true);
  const state = readState(dir);
  const info = daemonInfo(dir);
  console.log(
    JSON.stringify(
      {
        daemon: info,
        stateDir: dir,
        ciRedSha: state.ciRedSha,
        lastDevSha: state.lastDevSha,
        entries: sortQueue(state.entries),
      },
      null,
      2,
    ),
  );
  return 0;
}

if (import.meta.main) process.exit(await main());
