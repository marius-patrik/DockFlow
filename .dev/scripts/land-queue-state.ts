/**
 * Pure land-queue state transitions (no IO): enqueue/claim/settle,
 * stale-claim requeue, rule-resolved held requeue on dev advance,
 * stale-held prune verdicts, and the empty
 * pre-created slot guard. The retired integrator daemon owned git,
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

export type CiCheck =
  { kind: 'run'; run: CiRunObservation } | { kind: 'no-run' } | { kind: 'query-failed' };

export const failedJobConclusions = new Set(['failure', 'timed_out', 'startup_failure']);

/** Completed-run conclusions that carry no verdict on the head. */
export const inconclusiveConclusions = new Set([
  'cancelled',
  'skipped',
  'neutral',
  'action_required',
  'stale',
]);

/** State with the CI pause (red + inconclusive tracking) cleared. */
export function withoutCiPause(state: QueueState, now: string): QueueState {
  const next: QueueState = { ...state, updatedAt: now };
  delete next.ciRedSha;
  delete next.ciInconclusiveSha;
  delete next.ciInconclusiveSince;
  return next;
}

/** Land-queue daemon liveness as read from daemon.json. */
export interface DaemonInfo {
  pid: number;
  alive: boolean;
  heartbeatAt?: string;
  intervalMs?: number;
}

export type DaemonWatchdogVerdict = 'absent' | 'dead' | 'healthy' | 'stale-heartbeat';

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
