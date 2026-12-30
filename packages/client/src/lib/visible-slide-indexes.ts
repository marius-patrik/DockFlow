import type { SlideDeck } from './slide-model';

/** Visible slide indexes for a show: hidden slides are skipped. */
export function visibleSlideIndexes(deck: SlideDeck): number[] {
  const visible = deck.slides.flatMap((s, i) => (s.hidden ? [] : [i]));
  return visible.length > 0 ? visible : deck.slides.map((_, i) => i);
}
