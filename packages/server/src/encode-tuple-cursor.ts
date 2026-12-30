/**
 * Opaque keyset cursor for list APIs whose sort key is not a
 * timestamp (database.md §22): the `(key, id)` tuple of the last
 * returned row, base64url JSON. Same contract as
 * `encode-keyset-cursor.ts`; the cursor carries no authority.
 */
export interface TupleCursor {
  /** Primary sort key of the last returned row. */
  key: string;
  /** Unique tie-break of the last returned row. */
  id: string;
}

export function encodeTupleCursor(cursor: TupleCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
