import type { ClipboardCursor } from './encode-clipboard-cursor';

/**
 * Decode a clipboard keyset cursor (database.md §22). Malformed
 * cursors fail closed with a named error — never a silent
 * restart from the first page, which would re-deliver rows as
 * if new. Absent cursor is the first page.
 */
export function decodeClipboardCursor(value: string | undefined): ClipboardCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<ClipboardCursor> | null;
  if (
    !cursor ||
    typeof cursor.pinned !== 'boolean' ||
    typeof cursor.updatedAt !== 'string' ||
    Number.isNaN(Date.parse(cursor.updatedAt)) ||
    typeof cursor.id !== 'number' ||
    !Number.isInteger(cursor.id) ||
    cursor.id < 1
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { pinned: cursor.pinned, updatedAt: cursor.updatedAt, id: cursor.id };
}
