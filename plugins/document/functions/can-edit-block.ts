import { blockAuthor } from './block-author';
import type { RangeLock } from './collaboration';

export function canEditBlock(
  locks: RangeLock[],
  key: string,
  authorId: string,
  now: number,
): boolean {
  const holder = blockAuthor(locks, key, now);
  return holder === null || holder.authorId === authorId;
}
