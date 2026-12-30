import type { SlideDeck } from '../slide-model';

export function deckSections(deck: SlideDeck): string[] {
  return [...new Set(deck.slides.map((s) => s.section).filter(Boolean))];
}
