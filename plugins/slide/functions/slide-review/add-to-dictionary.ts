import type { SlideDeck } from '../slide-model';
import { normalizeReviewSettings } from './normalize-review-settings';

export function addToDictionary(deck: SlideDeck, word: string): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  const w = word.toLowerCase().trim();
  if (!w || s.customDictionary.includes(w)) return deck;
  return {
    ...deck,
    reviewSettings: { ...s, customDictionary: [...s.customDictionary, w].slice(0, 2_000) },
  };
}
