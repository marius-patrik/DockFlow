import { type AuthorIdentity, LOCK_TTL_MS, type RangeLock } from './collaboration';

export function acquireLock(
  locks: RangeLock[],
  key: string,
  author: AuthorIdentity,
  now: number,
): { locks: RangeLock[]; granted: boolean; holder: RangeLock | null } {
  const live = locks.filter((l) => l.expiresAt > now);
  const existing = live.find((l) => l.key === key);
  if (existing && existing.authorId !== author.id) {
    return { locks: live, granted: false, holder: existing };
  }
  const lock: RangeLock = {
    key,
    authorId: author.id,
    authorName: author.name,
    acquiredAt: existing?.acquiredAt ?? now,
    expiresAt: now + LOCK_TTL_MS,
  };
  return {
    locks: [...live.filter((l) => l.key !== key), lock],
    granted: true,
    holder: lock,
  };
}
