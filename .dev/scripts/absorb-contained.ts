import { effectivePriority } from './effective-priority';
import type { QueueEntry, QueueState } from './land-queue-state';

/**
 * Drop queued/held tips contained in a queued/claimed descendant
 * stack: merging the descendant lands the ancestor's commits, so
 * claiming both wastes a merge slot and can hold the ancestor for
 * conflicts the descendant already resolves. `ancestry` maps a
 * branch to the branches whose tips contain it (caller computes
 * it from git; equal SHAs contain each other). The absorber keeps
 * the ancestor's explicit flag and fix priority, so a fix tip
 * inside a feature stack still claims while dev is red. A held
 * descendant never absorbs (the ancestor may land clean alone),
 * a claimed ancestor is in flight and stays, and mutual
 * containment (same SHA) keeps exactly one survivor: claimed,
 * then fix priority, then earliest enqueued.
 */
export function absorbContained(
  state: QueueState,
  ancestry: ReadonlyMap<string, readonly string[]>,
  now = new Date().toISOString(),
): { state: QueueState; absorbed: { branch: string; into: string }[] } {
  const rank = (e: QueueEntry) =>
    `${e.status === 'claimed' ? 0 : 1}${effectivePriority(e)}${e.enqueuedAt}${e.branch}`;
  const byBranch = new Map(state.entries.map((e) => [e.branch, { ...e }]));
  const absorbed: { branch: string; into: string }[] = [];
  const candidates = state.entries
    .filter((e) => e.status === 'queued' || e.status === 'held')
    .sort((a, b) => rank(a).localeCompare(rank(b)));
  for (const candidate of candidates) {
    const entry = byBranch.get(candidate.branch);
    if (!entry) continue;
    const absorbers = (ancestry.get(candidate.branch) ?? [])
      .map((branch) => byBranch.get(branch))
      .filter(
        (other): other is QueueEntry =>
          other !== undefined &&
          other.branch !== candidate.branch &&
          (other.status === 'queued' || other.status === 'claimed') &&
          // Same-SHA mutual containment: only the higher-ranked
          // survivor absorbs, never the other way round.
          (!(ancestry.get(other.branch) ?? []).includes(candidate.branch) ||
            rank(other) < rank(entry)),
      )
      .sort((a, b) => rank(a).localeCompare(rank(b)));
    const into = absorbers[0];
    if (!into) continue;
    into.explicit = into.explicit || entry.explicit;
    if (effectivePriority(entry) === 0) into.containsFix = true;
    byBranch.delete(candidate.branch);
    absorbed.push({ branch: candidate.branch, into: into.branch });
  }
  if (absorbed.length === 0) return { state, absorbed };
  return {
    state: { ...state, entries: [...byBranch.values()], updatedAt: now },
    absorbed,
  };
}
