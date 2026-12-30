import { deleteComment } from '../slide-comments-text';
import type { SlideDeck } from '../slide-model';

export function deleteReviewComment(
  deck: SlideDeck,
  slideIndex: number,
  commentId: string,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === slideIndex ? deleteComment(slide, commentId) : slide,
    ),
  };
}
