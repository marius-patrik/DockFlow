import type { SlideDeck, SlideReviewRevision } from '../slide-model';

export function applyRevision(deck: SlideDeck, revision: SlideReviewRevision): SlideDeck {
  if (!revision.shapeId || revision.kind === 'formatting' || revision.kind === 'slide') return deck;
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === revision.slideIndex
        ? {
            ...slide,
            shapes: slide.shapes.map((s) =>
              s.id === revision.shapeId ? { ...s, text: revision.after } : s,
            ),
          }
        : slide,
    ),
  };
}
