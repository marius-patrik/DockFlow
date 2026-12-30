import { absorbContained } from './absorb-contained';
import { effectivePriority } from './effective-priority';
import type { QueueEntry, QueueState } from './land-queue-state';
import { sortQueue } from './sort-queue';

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
