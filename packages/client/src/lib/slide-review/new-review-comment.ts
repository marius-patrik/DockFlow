import { addComment } from '../slide-comments-text';
import type { SlideDeck } from '../slide-model';

export function newReviewComment(
  deck: SlideDeck,
  slideIndex: number,
  author: string,
  body: string,
  shapeId = '',
): SlideDeck {
  const i = Math.min(Math.max(0, slideIndex), deck.slides.length - 1);
  return {
    ...deck,
    slides: deck.slides.map((slide, idx) =>
      idx === i
        ? addComment(slide, {
            author: author || 'Reviewer',
            body,
            anchor: shapeId ? 'shape' : 'slide',
            shapeId,
          })
        : slide,
    ),
  };
}
