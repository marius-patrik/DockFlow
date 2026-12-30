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

export type CiVerdict = 'red' | 'green' | 'pending';

export type CiCheck =
  { kind: 'run'; run: CiRunObservation } | { kind: 'no-run' } | { kind: 'query-failed' };

export const failedJobConclusions = new Set(['failure', 'timed_out', 'startup_failure']);

export const inconclusiveConclusions = new Set([
  'cancelled',
  'skipped',
  'neutral',
  'action_required',
  'stale',
]);

export const withoutCiPause = (state: QueueState, now: string): QueueState => {
  const next: QueueState = { ...state, updatedAt: now };
  delete next.ciRedSha;
  delete next.ciInconclusiveSha;
  delete next.ciInconclusiveSince;
  return next;
};

/** Why a held entry is stale: its work is provably in dev already. */
export type HeldVerdict = 'landed' | 'superseded';

export interface DaemonInfo {
  pid: number;
  alive: boolean;
  heartbeatAt?: string;
  intervalMs?: number;
}

export type DaemonWatchdogVerdict = 'absent' | 'healthy' | 'dead' | 'stale-heartbeat';
