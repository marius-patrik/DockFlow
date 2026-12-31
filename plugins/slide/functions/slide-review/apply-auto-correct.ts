import type { SlideDeck } from '../slide-model';
import { changeSpelling } from './change-spelling';
import { normalizeReviewSettings } from './normalize-review-settings';

export function applyAutoCorrect(deck: SlideDeck): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  let next = deck;
  for (const entry of s.autoCorrect) next = changeSpelling(next, entry.from, entry.to, true);
  return next;
}
