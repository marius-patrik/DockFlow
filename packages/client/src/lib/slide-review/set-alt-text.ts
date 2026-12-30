import type { SlideDeck } from '../slide-model';

export function setAltText(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  altText: string,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === slideIndex
        ? {
            ...slide,
            shapes: slide.shapes.map((s) =>
              s.id === shapeId ? { ...s, altText: altText.slice(0, 1_000) } : s,
            ),
          }
        : slide,
    ),
  };
}
