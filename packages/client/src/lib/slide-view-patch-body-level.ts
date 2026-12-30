import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function patchBodyLevel(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  lineIndex: number,
  delta: number,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i !== slideIndex
        ? slide
        : {
            ...slide,
            shapes: slide.shapes.map((shape) => {
              if (shape.id !== shapeId || shape.role !== 'body') return shape;
              const levels = shape.text.split('\n').map((_, li) => shape.listLevels[li] ?? 0);
              levels[lineIndex] = Math.min(8, Math.max(0, (levels[lineIndex] ?? 0) + delta));
              return { ...shape, listLevels: levels };
            }),
          },
    ),
  };
}
