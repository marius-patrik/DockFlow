import type { SlideDeck } from '../slide-model';

export function deleteReviewInk(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? {
            ...slide,
            shapes: slide.shapes.filter((s) => s.kind !== 'ink'),
            recording: { ...slide.recording, strokes: [] },
          }
        : slide,
    ),
  };
}
