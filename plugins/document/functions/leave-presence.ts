import type { PresenceSession } from './collaboration';

export function leavePresence(sessions: PresenceSession[], authorId: string): PresenceSession[] {
  return sessions.filter((s) => s.author.id !== authorId);
}
