import type { ConversationTrashCursor } from './encode-conversation-trash-cursor';

/**
 * Decode a conversations-trash keyset cursor (database.md
 * §22). Malformed cursors fail closed with a named error —
 * never a silent restart from the first page. Absent cursor
 * is page one.
 */
export function decodeConversationTrashCursor(
  value: string | undefined,
): ConversationTrashCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<ConversationTrashCursor> | null;
  if (
    !cursor ||
    typeof cursor.deletedAt !== 'string' ||
    Number.isNaN(Date.parse(cursor.deletedAt)) ||
    typeof cursor.id !== 'number' ||
    !Number.isInteger(cursor.id) ||
    cursor.id < 1
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { deletedAt: cursor.deletedAt, id: cursor.id };
}
