import type { HeldVerdict, QueueState } from './land-queue-state';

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
