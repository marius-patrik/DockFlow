import type { QueueEntry, QueueState } from './land-queue-state';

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
