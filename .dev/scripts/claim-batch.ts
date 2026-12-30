import { absorbContained } from './absorb-contained';
import { effectivePriority } from './effective-priority';
import type { QueueEntry, QueueState, QueueStatus } from './land-queue-state';
import { sortQueue } from './sort-queue';

/** Claim the next batch atomically (caller holds the state lock). */
export function claimBatch(
  state: QueueState,
  claimId: string,
  pid: number,
  limit: number,
  now = new Date().toISOString(),
  ancestry?: ReadonlyMap<string, readonly string[]>,
): { state: QueueState; claimed: QueueEntry[] } {
  const absorbed = ancestry ? absorbContained(state, ancestry, now).state : state;
  const queued = sortQueue(absorbed.entries.filter((e) => e.status === 'queued'));
  const fixOnly = Boolean(absorbed.ciRedSha);
  const picked = queued
    .filter((e) => !fixOnly || effectivePriority(e) === 0)
    .slice(0, Math.max(1, limit));
  const pickedBranches = new Set(picked.map((e) => e.branch));
  const entries = absorbed.entries.map((e) =>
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
    state: { ...absorbed, entries, updatedAt: now },
    claimed: picked.flatMap((p) => entries.filter((e) => e.branch === p.branch)),
  };
}
