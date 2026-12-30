import type { SlideDeck } from '../slide-model';
import type { CommentRef } from './part-01';

export function commentRefs(deck: SlideDeck): CommentRef[] {
  return deck.slides.flatMap((slide, slideIndex) =>
    slide.comments.map((c) => ({
      slideIndex,
      commentId: c.id,
      author: c.author,
      body: c.body,
      resolved: c.resolved,
    })),
  );
}
