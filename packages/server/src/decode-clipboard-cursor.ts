import type { ClipboardCursor } from './encode-clipboard-cursor';

/**
 * Decode a clipboard keyset cursor from
 * `encode-clipboard-cursor.ts`. Malformed cursors fail closed
 * with a named error — never a silent restart from the first
 * page, which would re-deliver rows as if new.
 */
export function decodeClipboardCursor(value: string): ClipboardCursor {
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
