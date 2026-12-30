import type { SlideDeck } from '../slide-model';
import { resolveRevision } from './resolve-revision';

export function resolveAllRevisions(deck: SlideDeck, accept: boolean): SlideDeck {
  let next = deck;
  for (const r of deck.reviewRevisions.filter((x) => x.status === 'pending'))
    next = resolveRevision(next, r.id, accept);
  return next;
}
