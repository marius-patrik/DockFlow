import type { SlideDeck } from '../slide-model';
import { commentRefs } from './comment-refs';
import type { CommentRef } from './part-01';

export function nextComment(
  deck: SlideDeck,
  fromSlide: number,
  direction: 1 | -1,
): CommentRef | null {
  const refs = commentRefs(deck);
  if (refs.length === 0) return null;
  const ordered = direction === 1 ? refs : [...refs].reverse();
  return (ordered.find((r) =>
    direction === 1 ? r.slideIndex > fromSlide : r.slideIndex < fromSlide,
  ) ?? ordered[0])!;
}
