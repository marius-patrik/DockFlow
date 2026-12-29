/**
 * Pure land-queue state transitions (no IO): enqueue/claim/settle,
 * stale-claim requeue, stale-held prune verdicts, and the empty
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
  landedDevSha?: string;
  attempts?: number;
  heldCount?: number;
  settledAt?: string;
  firstSeenAt?: string;
}

export interface QueueState {
  entries: QueueEntry[];
  ciRedSha?: string;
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
        reason: undefined,
        claimId: undefined,
        claimPid: undefined,
        settledAt: undefined,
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
          attempts: (e.attempts ?? 0) + 1,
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
        settledAt: now,
      };
    }
    if (heldMap.has(e.branch)) {
      return {
        ...e,
        status: 'held' as QueueStatus,
        reason: heldMap.get(e.branch),
        claimId: undefined,
        claimPid: undefined,
        heldCount: (e.heldCount ?? 0) + 1,
        settledAt: now,
      };
    }
    return e;
  });
  return { ...state, entries, lastDevSha: devSha ?? state.lastDevSha, updatedAt: now };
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
