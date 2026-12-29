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
 *   bun run land:queue ensure          # start daemon if absent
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
import {
  acquireIntegrationLock,
  git,
  landBranches,
  landingRemote,
  landingRoot,
} from './landing-merge';

export type QueueStatus = 'queued' | 'claimed' | 'held' | 'landed';

export interface QueueEntry {
  branch: string;
  sha: string;
  status: QueueStatus;
  enqueuedAt: string;
  explicit: boolean;
  claimId?: string;
  claimPid?: number;
  claimedAt?: string;
  heartbeatAt?: string;
  reason?: string;
  landedDevSha?: string;
}

export interface QueueState {
  entries: QueueEntry[];
  ciRedSha?: string;
  lastDevSha?: string;
  updatedAt: string;
}

const emptyState = (): QueueState => ({ entries: [], updatedAt: new Date().toISOString() });

/** Fix-forward work lands first when dev is red or a fix is waiting. */
export function queuePriority(branch: string): number {
  return /(^|\/)(ci|fix)|ci-fix|fix-/.test(branch) ? 0 : 1;
}

export function sortQueue(entries: QueueEntry[]): QueueEntry[] {
  return [...entries].sort(
    (a, b) =>
      queuePriority(a.branch) - queuePriority(b.branch) ||
      a.enqueuedAt.localeCompare(b.enqueuedAt) ||
      a.branch.localeCompare(b.branch),
  );
}

/** Add/refresh entries; a held branch only requeues on a new SHA. */
export function enqueueEntries(
  state: QueueState,
  incoming: { branch: string; sha: string; explicit: boolean }[],
  now = new Date().toISOString(),
): QueueState {
  const entries = state.entries.map((e) => ({ ...e }));
  for (const item of incoming) {
    const existing = entries.find((e) => e.branch === item.branch);
    if (!existing) {
      entries.push({ ...item, status: 'queued', enqueuedAt: now });
    } else if (existing.sha !== item.sha && existing.status !== 'claimed') {
      Object.assign(existing, {
        sha: item.sha,
        status: 'queued' as QueueStatus,
        enqueuedAt: now,
        explicit: existing.explicit || item.explicit,
        reason: undefined,
        claimId: undefined,
        claimPid: undefined,
      });
    } else if (item.explicit) {
      existing.explicit = true;
    }
  }
  return { ...state, entries, updatedAt: now };
}

/** Claim the next batch atomically (caller holds the state lock). */
export function claimBatch(
  state: QueueState,
  claimId: string,
  pid: number,
  limit: number,
  now = new Date().toISOString(),
): { state: QueueState; claimed: QueueEntry[] } {
  const queued = sortQueue(state.entries.filter((e) => e.status === 'queued'));
  const fixOnly = Boolean(state.ciRedSha);
  const picked = queued
    .filter((e) => !fixOnly || queuePriority(e.branch) === 0)
    .slice(0, Math.max(1, limit));
  const pickedBranches = new Set(picked.map((e) => e.branch));
  const entries = state.entries.map((e) =>
    pickedBranches.has(e.branch)
      ? {
          ...e,
          status: 'claimed' as QueueStatus,
          claimId,
          claimPid: pid,
          claimedAt: now,
          heartbeatAt: now,
        }
      : e,
  );
  return {
    state: { ...state, entries, updatedAt: now },
    claimed: picked.flatMap((p) => entries.filter((e) => e.branch === p.branch)),
  };
}

/** Requeue claims whose daemon died or stopped heartbeating. */
export function requeueStaleClaims(
  state: QueueState,
  isAlive: (pid: number) => boolean,
  nowMs = Date.now(),
  staleMs = 10 * 60_000,
): QueueState {
  let changed = false;
  const entries = state.entries.map((e) => {
    if (e.status !== 'claimed') return e;
    const heartbeat = Date.parse(e.heartbeatAt ?? e.claimedAt ?? '');
    const stale = !e.claimPid || !isAlive(e.claimPid) || nowMs - heartbeat > staleMs;
    if (!stale) return e;
    changed = true;
    return {
      ...e,
      status: 'queued' as QueueStatus,
      claimId: undefined,
      claimPid: undefined,
      reason: 'stale claim requeued',
    };
  });
  return changed ? { ...state, entries, updatedAt: new Date(nowMs).toISOString() } : state;
}

export function settleEntries(
  state: QueueState,
  landed: string[],
  held: { branch: string; reason: string }[],
  devSha: string | undefined,
  now = new Date().toISOString(),
): QueueState {
  const landedSet = new Set(landed);
  const heldMap = new Map(held.map((h) => [h.branch, h.reason]));
  const entries = state.entries.map((e) => {
    if (landedSet.has(e.branch)) {
      return {
        ...e,
        status: 'landed' as QueueStatus,
        landedDevSha: devSha,
        claimId: undefined,
        claimPid: undefined,
        reason: undefined,
      };
    }
    if (heldMap.has(e.branch)) {
      return {
        ...e,
        status: 'held' as QueueStatus,
        reason: heldMap.get(e.branch),
        claimId: undefined,
        claimPid: undefined,
      };
    }
    return e;
  });
  return { ...state, entries, lastDevSha: devSha ?? state.lastDevSha, updatedAt: now };
}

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

function daemonInfo(dir: string): { pid: number; alive: boolean; heartbeatAt?: string } | null {
  const file = path.join(dir, 'daemon.json');
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { pid: number; heartbeatAt?: string };
    return { ...parsed, alive: pidAlive(parsed.pid) };
  } catch {
    return null;
  }
}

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
const isCandidate = (b: string) =>
  b.startsWith('agent/') &&
  !b.startsWith('agent/land-batch-') &&
  b !== 'agent/land-queue-daemon-held';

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
  const local = lines(
    (await git(['for-each-ref', 'refs/heads/agent', '--format=%(refname:short)'], root)).out,
  );
  const remoteBranches = lines(
    (await git(['for-each-ref', `refs/remotes/${remote}/agent`, '--format=%(refname:short)'], root))
      .out,
  ).map((b) => b.replace(new RegExp(`^${remote}/`), ''));
  const names = [...new Set([...local, ...remoteBranches])].filter(isCandidate);
  const wts = await worktreeMap();
  const candidates: { branch: string; sha: string; explicit: boolean }[] = [];
  for (const branch of names) {
    const localSha = (
      await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root)
    ).out.trim();
    const remoteSha = (
      await git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${branch}`], root)
    ).out.trim();
    if (!remoteSha || (localSha && localSha !== remoteSha)) continue; // unpushed: local != GitHub
    const ahead = Number(
      (await git(['rev-list', '--count', `${remote}/dev..${remoteSha}`], root)).out.trim(),
    );
    if (!ahead) continue;
    const dir = wts.get(branch);
    if (dir && (await git(['status', '--porcelain'], dir)).out.trim()) continue; // agent running
    const tipTime =
      Number((await git(['log', '-1', '--format=%ct', remoteSha], root)).out.trim()) * 1000;
    if (Date.now() - tipTime < quietMs) continue; // still being built
    candidates.push({ branch, sha: remoteSha, explicit: false });
  }
  // Stack tips only: a branch contained in another candidate lands with it.
  const tips: typeof candidates = [];
  for (const candidate of candidates) {
    let contained = false;
    for (const other of candidates) {
      if (other.branch === candidate.branch) continue;
      if ((await git(['merge-base', '--is-ancestor', candidate.sha, other.sha], root)).code === 0) {
        contained = true;
        break;
      }
    }
    if (!contained) tips.push(candidate);
  }
  return tips;
}

async function cleanupMerged(): Promise<void> {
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
  const remoteDelete: string[] = [];
  for (const branch of [...new Set([...merged, ...remoteMerged])]) {
    const dir = wts.get(branch);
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
  const proc = Bun.spawn(['bun', 'run', 'preflight', '--', '--base', `${remote}/dev`], {
    cwd: dir,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  return (await proc.exited) === 0 ? null : `batch preflight failed:\n${out.slice(-3000)}`;
}

async function landClaimed(dir: string, claimed: QueueEntry[]): Promise<void> {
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
        e.reason === 'integration lock busy'
          ? { ...e, status: 'queued' as QueueStatus, reason: undefined }
          : e,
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
          held.push({ branch: entry.branch, reason: single.error.slice(0, 500) });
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
        held.push({ branch: entry.branch, reason: result.error.slice(0, 500) });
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

async function checkCi(dir: string): Promise<void> {
  const state = readState(dir);
  const sha = state.lastDevSha;
  if (!sha) return;
  const proc = Bun.spawn(
    [
      'gh',
      'run',
      'list',
      '--branch',
      'dev',
      '--commit',
      sha,
      '--limit',
      '20',
      '--json',
      'workflowName,status,conclusion',
    ],
    { cwd: root, stdout: 'pipe', stderr: 'pipe' },
  );
  const out = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) return;
  try {
    const runs = JSON.parse(out) as { workflowName: string; status: string; conclusion: string }[];
    const ci = runs.find((r) => r.workflowName === 'CI');
    if (ci?.status !== 'completed') return;
    if (ci.conclusion === 'success' && state.ciRedSha) {
      await updateState(dir, (s) => ({ ...s, ciRedSha: undefined }));
      log(`CI green on dev ${sha.slice(0, 9)}; queue unpaused`);
    } else if (ci.conclusion === 'failure' && state.ciRedSha !== sha) {
      await updateState(dir, (s) => ({ ...s, ciRedSha: sha }));
      log(`CI RED on dev ${sha.slice(0, 9)}; non-fix landing paused, fix branches first`);
    }
  } catch {
    /* gh output shape changed; CI state stays as-is */
  }
}

async function cycle(dir: string): Promise<void> {
  await updateState(dir, (s) => requeueStaleClaims(s, pidAlive));
  // Holds caused by a missing local ref (remote-only branch) are
  // transient tooling failures, not conflicts: retry them.
  await updateState(dir, (s) => ({
    ...s,
    entries: s.entries.map((e) =>
      e.status === 'held' && e.reason?.includes('not something we can merge')
        ? { ...e, status: 'queued' as QueueStatus, reason: undefined }
        : e,
    ),
  }));
  await cleanupMerged();
  const discovered = await discover();
  if (discovered.length > 0) {
    await updateState(dir, (s) => enqueueEntries(s, discovered));
  }
  await checkCi(dir);
  const claimId = randomUUID();
  const { claimed } = await withStateLock(dir, () => {
    const result = claimBatch(readState(dir), claimId, process.pid, batchLimit);
    writeState(dir, result.state);
    return result;
  });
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
  await cleanupMerged();
}

function scriptHash(): string {
  return createHash('sha256')
    .update(readFileSync(import.meta.path))
    .digest('hex');
}

async function daemon(dir: string): Promise<number> {
  mkdirSync(dir, { recursive: true });
  const existing = daemonInfo(dir);
  if (existing?.alive && existing.pid !== process.pid) {
    log(`daemon already running pid ${existing.pid}`);
    return 0;
  }
  const writeDaemon = () =>
    writeFileSync(
      path.join(dir, 'daemon.json'),
      `${JSON.stringify({ pid: process.pid, heartbeatAt: new Date().toISOString() })}\n`,
    );
  writeDaemon();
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

async function ensureDaemon(dir: string): Promise<void> {
  const existing = daemonInfo(dir);
  if (existing?.alive) {
    log(`daemon already running pid ${existing.pid}`);
    return;
  }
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
  log(`daemon spawned pid ${child.pid}, log ${path.join(dir, 'daemon.log')}`);
}

async function main(): Promise<number> {
  const dir = await stateDir();
  if (command === 'daemon') return daemon(dir);
  if (command === 'ensure') {
    await ensureDaemon(dir);
    return 0;
  }
  if (command === 'stop') {
    const info = daemonInfo(dir);
    if (info?.alive) process.kill(info.pid, 'SIGTERM');
    rmSync(path.join(dir, 'daemon.json'), { force: true });
    log(info?.alive ? `daemon pid ${info.pid} stopped` : 'daemon not running');
    return 0;
  }
  if (command === 'enqueue') {
    const branches = args.filter((a) => !a.startsWith('--') && a !== 'enqueue');
    const incoming: { branch: string; sha: string; explicit: boolean }[] = [];
    for (const branch of branches) {
      if (!isCandidate(branch)) continue;
      const sha =
        (
          await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root)
        ).out.trim() ||
        (
          await git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${branch}`], root)
        ).out.trim();
      if (sha) incoming.push({ branch, sha, explicit: true });
    }
    if (incoming.length > 0) await updateState(dir, (s) => enqueueEntries(s, incoming));
    log(`enqueued ${incoming.map((i) => i.branch).join(', ') || 'nothing'}`);
    if (args.includes('--ensure')) await ensureDaemon(dir);
    return 0;
  }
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
