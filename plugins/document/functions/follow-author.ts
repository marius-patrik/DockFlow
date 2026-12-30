import type { PresenceSession } from './collaboration';

/** Follow target must be a present author other than oneself. */
export function followAuthor(
  sessions: PresenceSession[],
  authorId: string,
  targetId: string | null,
): PresenceSession[] {
  if (
    targetId !== null &&
    (targetId === authorId || !sessions.some((s) => s.author.id === targetId))
  ) {
    return sessions;
  }
  return sessions.map((s) => (s.author.id === authorId ? { ...s, following: targetId } : s));
}
