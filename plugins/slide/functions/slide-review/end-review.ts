import type { SlideDeck } from '../slide-model';
import { normalizeReviewSettings } from './normalize-review-settings';
import { resolveAllRevisions } from './resolve-all-revisions';

/** End Review: accept everything pending, stop tracking. */
export function endReview(deck: SlideDeck): SlideDeck {
  const accepted = resolveAllRevisions(deck, true);
  const s = normalizeReviewSettings(accepted.reviewSettings);
  return { ...accepted, reviewSettings: { ...s, compareTracking: false } };
}
