import type { KeysetCursor } from './encode-keyset-cursor';

/**
 * Decode a keyset cursor from `encode-keyset-cursor.ts`. Malformed
 * cursors fail closed with a named error — never a silent restart
 * from the first page, which would re-deliver rows as if new.
 */
export function decodeKeysetCursor(value: string): KeysetCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<KeysetCursor> | null;
  if (
    !cursor ||
    typeof cursor.createdAt !== 'string' ||
    typeof cursor.id !== 'string' ||
    !cursor.id ||
    Number.isNaN(Date.parse(cursor.createdAt))
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { createdAt: cursor.createdAt, id: cursor.id };
}
