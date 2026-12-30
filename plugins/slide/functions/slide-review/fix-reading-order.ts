import type { SlideDeck } from '../slide-model';

/** Reading-order fix: title first, then shapes top-to-bottom. */
export function fixReadingOrder(deck: SlideDeck, slideIndex: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === slideIndex
        ? {
            ...slide,
            shapes: [...slide.shapes].sort((a, b) =>
              a.role === 'title' ? -1 : b.role === 'title' ? 1 : a.y - b.y || a.x - b.x,
            ),
          }
        : slide,
    ),
  };
}
