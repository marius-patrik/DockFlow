/**
 * Opaque keyset (cursor) pagination token (database.md §22): the
 * sort-key tuple of the last row of a page, base64url JSON. List
 * APIs page by `WHERE (sort_key, id) < cursor` instead of OFFSET,
 * so concurrent inserts cannot shift a page. The cursor carries
 * no authority — the query still scopes to the caller.
 */
export interface KeysetCursor {
  /** ISO timestamp sort key of the last returned row. */
  createdAt: string;
  /** Unique tie-break id of the last returned row. */
  id: string;
}

export function encodeKeysetCursor(cursor: KeysetCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
