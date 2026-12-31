import type { PresenceSession, RemoteCaretFlag } from './collaboration';

/** Caret/selection flags for everyone except the local author. */
export function remoteCaretFlags(
  sessions: PresenceSession[],
  localAuthorId: string,
  docLength: number,
): RemoteCaretFlag[] {
  const clamp = (pos: number) => Math.max(0, Math.min(docLength, pos));
  return sessions
    .filter((s) => s.author.id !== localAuthorId)
    .map((s) => ({
      authorId: s.author.id,
      name: s.author.name,
      colour: s.author.colour,
      region: s.region,
      caret: clamp(s.caret),
      selectionFrom: clamp(Math.min(s.selectionFrom, s.selectionTo)),
      selectionTo: clamp(Math.max(s.selectionFrom, s.selectionTo)),
      label: s.author.name,
    }));
}
