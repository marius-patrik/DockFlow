import { absorbContained } from './absorb-contained';
import type { QueueState, QueueStatus } from './land-queue-state';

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
