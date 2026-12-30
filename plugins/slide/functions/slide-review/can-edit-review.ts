import type { SlideDeck } from '../slide-model';
import { normalizeReviewSettings } from './normalize-review-settings';

export function canEditReview(deck: SlideDeck, author: string): boolean {
  const s = normalizeReviewSettings(deck.reviewSettings);
  if (!s.restrictEditing) return true;
  return !s.blockedAuthors.some((a) => a.toLowerCase() === author.trim().toLowerCase());
}
