/**
 * Pure land-queue state transitions (no IO): enqueue/claim/settle,
 * stale-claim requeue, rule-resolved held requeue on dev advance,
 * stale-held prune verdicts, and the empty
 * pre-created slot guard. The daemon in land-queue.ts owns git,
 * locks and processes; everything here is unit-tested directly.
 */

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
  /** Dev head the tip was held against; rule-resolved holds retry past it. */
  heldAtDevSha?: string;
  landedDevSha?: string;
  attempts?: number;
  heldCount?: number;
  /** Absorbed a contained fix-priority tip: claims while dev is red. */
  containsFix?: boolean;
  settledAt?: string;
  firstSeenAt?: string;
}

export interface QueueState {
  entries: QueueEntry[];
  ciRedSha?: string;
  /** First inconclusive (cancelled/no-run) observation for a head. */
  ciInconclusiveSha?: string;
  ciInconclusiveSince?: string;
  lastDevSha?: string;
  updatedAt: string;
}

export const emptyState = (): QueueState => ({ entries: [], updatedAt: new Date().toISOString() });

/** Fix-forward work lands first when dev is red or a fix is waiting. */
export function queuePriority(branch: string): number {
  return /(^|\/)(ci|fix|efficiency|land-queue)|ci-fix|fix-/.test(branch) ? 0 : 1;
}

export function sortQueue(entries: QueueEntry[]): QueueEntry[] {
  return [...entries].sort(
    (a, b) =>
      effectivePriority(a) - effectivePriority(b) ||
      a.enqueuedAt.localeCompare(b.enqueuedAt) ||
      a.branch.localeCompare(b.branch),
  );
}

/** Branch-name priority, raised by an absorbed contained fix tip. */
export function effectivePriority(entry: QueueEntry): number {
  return entry.containsFix ? 0 : queuePriority(entry.branch);
}

/** Add/refresh entries; a held branch requeues on a new SHA (or,
 * for rule-resolved conflicts only, when dev advances — below). */
export function enqueueEntries(
  state: QueueState,
  incoming: { branch: string; sha: string; explicit: boolean }[],
  now = new Date().toISOString(),
  ancestry?: ReadonlyMap<string, readonly string[]>,
): QueueState {
  const entries = state.entries.map((e) => ({ ...e }));
  for (const item of incoming) {
    const existing = entries.find((e) => e.branch === item.branch);
    if (!existing) {
      entries.push({
        ...item,
        status: 'queued',
        enqueuedAt: now,
        firstSeenAt: now,
        attempts: 0,
        heldCount: 0,
      });
    } else if (existing.sha !== item.sha && existing.status !== 'claimed') {
      Object.assign(existing, {
        sha: item.sha,
        status: 'queued' as QueueStatus,
        enqueuedAt: now,
        explicit: existing.explicit || item.explicit,
      });
      delete existing.reason;
      delete existing.heldAtDevSha;
      delete existing.claimId;
      delete existing.claimPid;
      delete existing.settledAt;
    } else if (item.explicit) {
      existing.explicit = true;
    }
  }
  const next = { ...state, entries, updatedAt: now };
  return ancestry ? absorbContained(next, ancestry, now).state : next;
}

/**
 * Drop queued/held tips contained in a queued/claimed descendant
 * stack: merging the descendant lands the ancestor's commits, so
 * claiming both wastes a merge slot and can hold the ancestor for
 * conflicts the descendant already resolves. `ancestry` maps a
 * branch to the branches whose tips contain it (caller computes
 * it from git; equal SHAs contain each other). The absorber keeps
 * the ancestor's explicit flag and fix priority, so a fix tip
 * inside a feature stack still claims while dev is red. A held
 * descendant never absorbs (the ancestor may land clean alone),
 * a claimed ancestor is in flight and stays, and mutual
 * containment (same SHA) keeps exactly one survivor: claimed,
 * then fix priority, then earliest enqueued.
 */
export function absorbContained(
  state: QueueState,
  ancestry: ReadonlyMap<string, readonly string[]>,
  now = new Date().toISOString(),
): { state: QueueState; absorbed: { branch: string; into: string }[] } {
  const rank = (e: QueueEntry) =>
    `${e.status === 'claimed' ? 0 : 1}${effectivePriority(e)}${e.enqueuedAt}${e.branch}`;
  const byBranch = new Map(state.entries.map((e) => [e.branch, { ...e }]));
  const absorbed: { branch: string; into: string }[] = [];
  const candidates = state.entries
    .filter((e) => e.status === 'queued' || e.status === 'held')
    .sort((a, b) => rank(a).localeCompare(rank(b)));
  for (const candidate of candidates) {
    const entry = byBranch.get(candidate.branch);
    if (!entry) continue;
    const absorbers = (ancestry.get(candidate.branch) ?? [])
      .map((branch) => byBranch.get(branch))
      .filter(
        (other): other is QueueEntry =>
          other !== undefined &&
          other.branch !== candidate.branch &&
          (other.status === 'queued' || other.status === 'claimed') &&
          // Same-SHA mutual containment: only the higher-ranked
          // survivor absorbs, never the other way round.
          (!(ancestry.get(other.branch) ?? []).includes(candidate.branch) ||
            rank(other) < rank(entry)),
      )
      .sort((a, b) => rank(a).localeCompare(rank(b)));
    const into = absorbers[0];
    if (!into) continue;
    into.explicit = into.explicit || entry.explicit;
    if (effectivePriority(entry) === 0) into.containsFix = true;
    byBranch.delete(candidate.branch);
    absorbed.push({ branch: candidate.branch, into: into.branch });
  }
  if (absorbed.length === 0) return { state, absorbed };
  return {
    state: { ...state, entries: [...byBranch.values()], updatedAt: now },
    absorbed,
  };
}

/** Claim the next batch atomically (caller holds the state lock). */
export function claimBatch(
  stateInput: QueueState,
  claimId: string,
  pid: number,
  limit: number,
  now = new Date().toISOString(),
  ancestry?: ReadonlyMap<string, readonly string[]>,
): { state: QueueState; claimed: QueueEntry[] } {
  const state = ancestry ? absorbContained(stateInput, ancestry, now).state : stateInput;
  const queued = sortQueue(state.entries.filter((e) => e.status === 'queued'));
  const fixOnly = Boolean(state.ciRedSha);
  const picked = queued
    .filter((e) => !fixOnly || effectivePriority(e) === 0)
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
          attempts: (e.attempts ?? 0) + 1,
        }
      : e,
  );
  return {
    state: { ...state, entries, updatedAt: now },
    claimed: picked.flatMap((p) => entries.filter((e) => e.branch === p.branch)),
  };
}

/** One CI job as reported for a workflow run on the dev head. */
export interface CiJobObservation {
  name: string;
  status: string;
  conclusion: string | null;
}

/** The CI workflow run observed on a dev head SHA, jobs included. */
export interface CiRunObservation {
  status: string;
  conclusion: string | null;
  jobs: CiJobObservation[];
}

export type CiVerdict =
  'red' | 'green' | 'pending' | 'inconclusive' | 'superseded' | 'query-failed';

/** One check of CI on the dev head, query outcome included. */
export type CiCheck =
  { kind: 'run'; run: CiRunObservation } | { kind: 'no-run' } | { kind: 'query-failed' };

const failedJobConclusions = new Set(['failure', 'timed_out', 'startup_failure']);
const inconclusiveConclusions = new Set([
  'cancelled',
  'skipped',
  'neutral',
  'action_required',
  'stale',
]);

/**
 * Pick the CI run that decides a head from `gh run list` order
 * (newest first): any fully successful run proves the head green
 * (a later cancelled re-run does not unprove it); otherwise the
 * newest run decides, so a re-run after a cancellation is heard.
 */
export function selectCiRun<
  T extends { workflowName: string; status: string; conclusion: string | null },
>(runs: readonly T[]): T | undefined {
  const ci = runs.filter((r) => r.workflowName === 'CI');
  return ci.find((r) => r.status === 'completed' && r.conclusion === 'success') ?? ci[0];
}

const withoutCiPause = (state: QueueState, now: string): QueueState => {
  const next: QueueState = { ...state, updatedAt: now };
  delete next.ciRedSha;
  delete next.ciInconclusiveSha;
  delete next.ciInconclusiveSince;
  return next;
};

/**
 * Fold one CI check for the dev head into the pause state.
 * Exact semantics — the pause clears only two ways:
 *   green: a fully successful CI run on the current head;
 *   superseded: the red SHA is no longer the head and the new
 *     head stays inconclusive (cancelled/skipped/… run, or no
 *     run at all) for the whole grace window, so no verdict is
 *     forthcoming for the head that replaced the red one.
 * Everything else keeps or sets the pause and re-queries next
 * cycle: any job concluding in failure pauses immediately, even
 * mid-run; a pending run with no failed jobs keeps an existing
 * pause; an inconclusive run on the red head itself never
 * clears it (a fix landing supersedes the head instead); a
 * failed gh query is no evidence either way and does not start
 * or advance the inconclusive grace. Fix branches keep
 * claiming throughout (claimBatch).
 */
export function applyCiCheck(
  state: QueueState,
  sha: string,
  check: CiCheck,
  now = new Date().toISOString(),
  inconclusiveGraceMs = 10 * 60_000,
): { state: QueueState; verdict: CiVerdict; failedJobs: string[] } {
  if (check.kind === 'query-failed') return { state, verdict: 'query-failed', failedJobs: [] };
  const run = check.kind === 'run' ? check.run : null;
  const failedJobs = (run?.jobs ?? [])
    .filter((job) => job.conclusion !== null && failedJobConclusions.has(job.conclusion))
    .map((job) => job.name);
  if (run?.status === 'completed' && run.conclusion === 'success') {
    if (!state.ciRedSha && !state.ciInconclusiveSha) return { state, verdict: 'green', failedJobs };
    return { state: withoutCiPause(state, now), verdict: 'green', failedJobs };
  }
  const runFailed = run?.status === 'completed' && run.conclusion === 'failure';
  if (runFailed || failedJobs.length > 0) {
    if (state.ciRedSha === sha && !state.ciInconclusiveSha)
      return { state, verdict: 'red', failedJobs };
    const next: QueueState = { ...state, ciRedSha: sha, updatedAt: now };
    delete next.ciInconclusiveSha;
    delete next.ciInconclusiveSince;
    return { state: next, verdict: 'red', failedJobs };
  }
  const inconclusive =
    run === null ||
    (run.status === 'completed' &&
      run.conclusion !== null &&
      inconclusiveConclusions.has(run.conclusion));
  if (!inconclusive) {
    // Pending (queued/in progress/…): a verdict is coming.
    if (!state.ciInconclusiveSha) return { state, verdict: 'pending', failedJobs };
    const next: QueueState = { ...state, updatedAt: now };
    delete next.ciInconclusiveSha;
    delete next.ciInconclusiveSince;
    return { state: next, verdict: 'pending', failedJobs };
  }
  if (!state.ciRedSha) return { state, verdict: 'inconclusive', failedJobs };
  if (state.ciRedSha === sha) {
    // The red head itself is inconclusive now (cancelled re-run,
    // deleted run): the pause stands until green or a fix
    // supersedes the head; no grace runs against it.
    if (state.ciInconclusiveSha === sha) return { state, verdict: 'inconclusive', failedJobs };
    return {
      state: { ...state, ciInconclusiveSha: sha, ciInconclusiveSince: now, updatedAt: now },
      verdict: 'inconclusive',
      failedJobs,
    };
  }
  const since =
    state.ciInconclusiveSha === sha && state.ciInconclusiveSince ? state.ciInconclusiveSince : now;
  if (Date.parse(now) - Date.parse(since) >= inconclusiveGraceMs) {
    return { state: withoutCiPause(state, now), verdict: 'superseded', failedJobs };
  }
  if (state.ciInconclusiveSha === sha) return { state, verdict: 'inconclusive', failedJobs };
  return {
    state: { ...state, ciInconclusiveSha: sha, ciInconclusiveSince: since, updatedAt: now },
    verdict: 'inconclusive',
    failedJobs,
  };
}

/** Fold a CI run observation (applyCiCheck with a run in hand). */
export function applyCiObservation(
  state: QueueState,
  sha: string,
  run: CiRunObservation,
  now = new Date().toISOString(),
): { state: QueueState; verdict: CiVerdict; failedJobs: string[] } {
  return applyCiCheck(state, sha, { kind: 'run', run }, now);
}

/** Daemon liveness as recorded in daemon.json plus a pid probe. */
export interface DaemonInfo {
  pid: number;
  alive: boolean;
  heartbeatAt?: string;
  intervalMs?: number;
}

export type DaemonWatchdogVerdict = 'absent' | 'healthy' | 'dead' | 'stale-heartbeat';

/**
 * Watchdog decision: respawn only a daemon that was running
 * here and is now dead or wedged (heartbeat older than the
 * stale bound, itself at least four heartbeat intervals). An
 * absent daemon is never first-started by the watchdog — that
 * stays the enqueue/ensure path — and a missing/unparseable
 * heartbeat on a live pid counts as wedged, since the daemon
 * rewrites it every interval.
 */
export function daemonWatchdog(
  info: DaemonInfo | null,
  nowMs = Date.now(),
  staleMs = 90_000,
): DaemonWatchdogVerdict {
  if (!info) return 'absent';
  if (!info.alive) return 'dead';
  const bound = Math.max(staleMs, 4 * (info.intervalMs ?? 0));
  const heartbeat = Date.parse(info.heartbeatAt ?? '');
  return Number.isFinite(heartbeat) && nowMs - heartbeat <= bound ? 'healthy' : 'stale-heartbeat';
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
    const next: QueueEntry = { ...e, status: 'queued', reason: 'stale claim requeued' };
    delete next.claimId;
    delete next.claimPid;
    return next;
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
  const entries: QueueEntry[] = state.entries.map((e) => {
    if (landedSet.has(e.branch)) {
      const next: QueueEntry = { ...e, status: 'landed', settledAt: now };
      if (devSha) next.landedDevSha = devSha;
      else delete next.landedDevSha;
      delete next.claimId;
      delete next.claimPid;
      delete next.reason;
      delete next.heldAtDevSha;
      return next;
    }
    const reason = heldMap.get(e.branch);
    if (reason !== undefined) {
      const next: QueueEntry = {
        ...e,
        status: 'held',
        reason,
        heldCount: (e.heldCount ?? 0) + 1,
        settledAt: now,
      };
      if (devSha) next.heldAtDevSha = devSha;
      delete next.claimId;
      delete next.claimPid;
      return next;
    }
    return e;
  });
  const next: QueueState = { ...state, entries, updatedAt: now };
  if (devSha) next.lastDevSha = devSha;
  return next;
}

/**
 * Conflict files named by a held reason, in the two shapes the
 * daemon writes: `conflicts: a, b` from a merge attempt and
 * `conflict forecast: CONFLICT (content): Merge conflict in a`
 * (one line per file) from the parallel forecast. Any other
 * reason (preflight, batch error) names no conflict files.
 */
export function heldConflictFiles(reason: string | undefined): string[] {
  if (!reason) return [];
  if (reason.startsWith('conflicts: ')) {
    return reason
      .slice('conflicts: '.length)
      .split(', ')
      .map((f) => f.trim())
      .filter(Boolean);
  }
  return [...reason.matchAll(/Merge conflict in (\S+)/g)].map((m) => m[1] ?? '').filter(Boolean);
}

/**
 * Requeue held tips whose conflicts are all rule-resolved paths
 * (PLAN, append-only union, database checklist, migration
 * renumber — the caller passes the predicate) once dev has
 * advanced past the head they were held against: the mechanism
 * that resolves them may have landed, or dev's side of the
 * conflict may have moved. A tip re-held at the new head records
 * that head in settleEntries, so each dev advance retries it at
 * most once — no claim/hold loop on a static dev. Legacy holds
 * with no recorded head requeue once under the same rule, which
 * is how holds predating a mechanism get their retry when it
 * lands. Holds naming any other file stay held for a new commit.
 */
export function requeueRuleResolvedHeld(
  state: QueueState,
  devSha: string,
  isRuleResolved: (file: string) => boolean,
  now = new Date().toISOString(),
): { state: QueueState; requeued: string[] } {
  const requeued: string[] = [];
  const entries = state.entries.map((e) => {
    if (e.status !== 'held' || e.heldAtDevSha === devSha) return e;
    const files = heldConflictFiles(e.reason);
    if (files.length === 0 || !files.every(isRuleResolved)) return e;
    requeued.push(e.branch);
    const next: QueueEntry = { ...e, status: 'queued', enqueuedAt: now };
    delete next.reason;
    delete next.heldAtDevSha;
    delete next.settledAt;
    return next;
  });
  return {
    state: requeued.length > 0 ? { ...state, entries, updatedAt: now } : state,
    requeued,
  };
}

/** Why a held entry is stale: its work is provably in dev already. */
export type HeldVerdict = 'landed' | 'superseded';

/**
 * Drop held entries whose branch is gone remotely and whose commits
 * are in dev ('landed': tip is a dev ancestor) or patch/tree
 * equivalent to dev content ('superseded'). Verdicts are computed
 * by the caller from git; entries without a verdict, and every
 * non-held entry, stay exactly as they are — a held tip that still
 * exists remotely, or whose commits are not provably in dev, keeps
 * its hold until a new commit requeues it.
 */
export function pruneStaleHeld(
  state: QueueState,
  verdicts: ReadonlyMap<string, HeldVerdict>,
  now = new Date().toISOString(),
): { state: QueueState; pruned: { branch: string; verdict: HeldVerdict }[] } {
  const pruned: { branch: string; verdict: HeldVerdict }[] = [];
  const entries = state.entries.filter((e) => {
    const verdict = e.status === 'held' ? verdicts.get(e.branch) : undefined;
    if (!verdict) return true;
    pruned.push({ branch: e.branch, verdict });
    return false;
  });
  return {
    state: pruned.length > 0 ? { ...state, entries, updatedAt: now } : state,
    pruned,
  };
}

/**
 * A clean pre-created slot branch carries no commits of its own: its
 * tip is the dev tip, or (dev has since moved) a first-parent dev
 * commit checked out in a worktree awaiting its agent. Such a
 * branch is an ancestor of dev, so merged-branch cleanup would
 * delete the slot under the agent about to start. A branch the
 * queue itself landed is real merged work and cleans up normally,
 * as does a merged tip off the first-parent chain (a slice merged
 * by merge commit) and a remote-only branch behind dev.
 */
export function isEmptyPreCreated(input: {
  shas: string[];
  devSha: string;
  firstParentDev: ReadonlySet<string>;
  hasWorktree: boolean;
  queueLanded: boolean;
}): boolean {
  if (input.queueLanded || input.shas.length === 0) return false;
  return input.shas.every(
    (sha) => sha === input.devSha || (input.hasWorktree && input.firstParentDev.has(sha)),
  );
}
