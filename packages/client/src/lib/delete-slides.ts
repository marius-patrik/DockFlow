import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Delete slides by index; a deck always keeps at least one slide. */
export function deleteSlides(deck: SlideDeck, indexes: number[]): SlideDeck {
  const drop = new Set(indexes);
  const slides = deck.slides.filter((_, i) => !drop.has(i));
  return slides.length > 0 ? { ...deck, slides } : deck;
}
