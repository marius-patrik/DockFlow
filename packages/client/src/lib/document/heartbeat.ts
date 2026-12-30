import type { PresenceSession } from './collaboration';

export function heartbeat(
  sessions: PresenceSession[],
  authorId: string,
  patch: Partial<Omit<PresenceSession, 'author'>>,
  now: number,
): PresenceSession[] {
  return sessions.map((s) => (s.author.id === authorId ? { ...s, ...patch, lastSeenAt: now } : s));
}
