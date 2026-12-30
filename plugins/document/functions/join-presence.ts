import type { AuthorIdentity, PresenceMode, PresenceSession } from './collaboration';

export function joinPresence(
  sessions: PresenceSession[],
  author: AuthorIdentity,
  now: number,
  mode: PresenceMode = 'editing',
): PresenceSession[] {
  const rest = sessions.filter((s) => s.author.id !== author.id);
  return [
    ...rest,
    {
      author,
      mode,
      region: 'body',
      caret: 0,
      selectionFrom: 0,
      selectionTo: 0,
      lastSeenAt: now,
      following: null,
    },
  ];
}
