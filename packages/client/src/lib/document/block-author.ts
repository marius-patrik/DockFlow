import type { RangeLock } from './collaboration';

/** Block author = current lock holder for the block, if any. */
export function blockAuthor(locks: RangeLock[], key: string, now: number): RangeLock | null {
  return locks.find((l) => l.key === key && l.expiresAt > now) ?? null;
}
