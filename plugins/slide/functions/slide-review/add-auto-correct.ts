import type { SlideDeck } from '../slide-model';
import { normalizeReviewSettings } from './normalize-review-settings';

export function addAutoCorrect(deck: SlideDeck, from: string, to: string): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  if (!from.trim() || !to.trim()) return deck;
  const rest = s.autoCorrect.filter((e) => e.from.toLowerCase() !== from.toLowerCase());
  return { ...deck, reviewSettings: { ...s, autoCorrect: [...rest, { from, to }].slice(0, 500) } };
}
