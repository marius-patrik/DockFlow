import type { SlideDeck } from '../slide-model';
import { compareDecks } from './compare-decks';
import { normalizeReviewSettings } from './normalize-review-settings';

export function startCompare(deck: SlideDeck, other: SlideDeck, author = ''): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  return {
    ...deck,
    reviewSettings: { ...s, compareTracking: true },
    reviewRevisions: compareDecks(deck, other, author),
  };
}
