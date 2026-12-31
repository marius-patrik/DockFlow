import type { DocumentRevision } from './review';

/** Previous/next tracked-change navigation, wrapping. */
export function adjacentRevisionIndex(
  revisions: DocumentRevision[],
  current: number,
  direction: 1 | -1,
): number {
  if (revisions.length === 0) return -1;
  if (current < 0) return direction === 1 ? 0 : revisions.length - 1;
  return (current + direction + revisions.length) % revisions.length;
}
