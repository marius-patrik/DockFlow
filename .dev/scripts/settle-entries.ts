import type { QueueEntry, QueueState } from './land-queue-state';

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
