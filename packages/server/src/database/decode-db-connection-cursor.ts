import type { DbConnectionCursor } from './encode-db-connection-cursor';

/**
 * Decode a cursor from `encode-db-connection-cursor.ts`. Malformed
 * cursors fail closed with a named error — never a silent restart
 * from the first page, which would re-deliver rows as if new.
 */
export function decodeDbConnectionCursor(value: string | undefined): DbConnectionCursor | null {
  if (value === undefined) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<DbConnectionCursor> | null;
  if (
    !cursor ||
    typeof cursor.name !== 'string' ||
    typeof cursor.id !== 'number' ||
    !Number.isInteger(cursor.id) ||
    cursor.id < 1
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { name: cursor.name, id: cursor.id };
}
