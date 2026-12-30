import type { SlideDeck } from '../slide-model';
import { normalizeReviewSettings } from './normalize-review-settings';

export function ignoreWord(deck: SlideDeck, word: string, all: boolean): SlideDeck {
  if (!all) return deck; // ignore-once is UI session state
  const s = normalizeReviewSettings(deck.reviewSettings);
  const w = word.toLowerCase();
  if (s.ignoreAllWords.includes(w)) return deck;
  return {
    ...deck,
    reviewSettings: { ...s, ignoreAllWords: [...s.ignoreAllWords, w].slice(0, 2_000) },
  };
}
