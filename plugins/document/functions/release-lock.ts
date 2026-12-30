import type { RangeLock } from './collaboration';

export function releaseLock(locks: RangeLock[], key: string, authorId: string): RangeLock[] {
  return locks.filter((l) => !(l.key === key && l.authorId === authorId));
}
