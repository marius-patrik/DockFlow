import { heldConflictFiles } from './held-conflict-files';
import type { QueueEntry, QueueState } from './land-queue-state';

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
