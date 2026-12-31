/**
 * Opaque keyset cursor for the browser bookmarks list
 * (database.md §22): the `(sort_order, id)` tuple of the last
 * row of a page, base64url JSON. Sort order is an integer, so
 * this carries its own shape instead of the shared timestamp
 * cursor (`encode-keyset-cursor.ts`). The cursor carries no
 * authority — the query still scopes to the caller.
 */
export interface BrowserBookmarkCursor {
  /** Explicit bookmark order of the last returned row. */
  sortOrder: number;
  /** Unique tie-break id of the last returned row. */
  id: number;
}

export function encodeBrowserBookmarkCursor(cursor: BrowserBookmarkCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
