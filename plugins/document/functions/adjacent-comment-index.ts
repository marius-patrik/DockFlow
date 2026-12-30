import type { DocumentComment } from './review';

/** Index of the next/previous comment relative to `current` (-1 = none). */
export function adjacentCommentIndex(
  comments: DocumentComment[],
  current: number,
  direction: 1 | -1,
): number {
  if (comments.length === 0) return -1;
  if (current < 0) return direction === 1 ? 0 : comments.length - 1;
  return (current + direction + comments.length) % comments.length;
}
