import type { SlideDeck } from '../slide-model';
import { applyRevision } from './apply-revision';

export function resolveRevision(deck: SlideDeck, revisionId: string, accept: boolean): SlideDeck {
  const revision = deck.reviewRevisions.find((r) => r.id === revisionId);
  if (!revision || revision.status !== 'pending') return deck;
  const next = accept ? applyRevision(deck, revision) : deck;
  return {
    ...next,
    reviewRevisions: next.reviewRevisions.map((r) =>
      r.id === revisionId ? { ...r, status: accept ? 'accepted' : 'rejected' } : r,
    ),
  };
}
