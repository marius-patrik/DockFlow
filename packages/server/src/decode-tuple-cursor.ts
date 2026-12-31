import type { TupleCursor } from './encode-tuple-cursor';

/**
 * Decode a tuple cursor from `encode-tuple-cursor.ts`. Malformed
 * cursors fail closed with a named error — never a silent restart
 * from the first page.
 */
export function decodeTupleCursor(value: string): TupleCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<TupleCursor> | null;
  if (!cursor || typeof cursor.key !== 'string' || typeof cursor.id !== 'string' || !cursor.id) {
    throw new Error('Invalid pagination cursor');
  }
  return { key: cursor.key, id: cursor.id };
}
