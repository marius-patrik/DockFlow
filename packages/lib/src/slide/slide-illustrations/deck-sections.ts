import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function deckSections(deck: SlideDeck): string[] {
  return [...new Set(deck.slides.map((s) => s.section).filter(Boolean))];
}
