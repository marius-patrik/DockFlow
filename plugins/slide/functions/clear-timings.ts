import type { SlideDeck } from './slide-model';

export function clearTimings(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? { ...slide, transition: { ...slide.transition, advanceAfterMs: 0 } }
        : slide,
    ),
  };
}
