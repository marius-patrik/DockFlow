import type { BrowserBookmarkCursor } from './encode-browser-bookmark-cursor';

/**
 * Decode a browser bookmarks keyset cursor (database.md §22).
 * Malformed cursors fail closed with a named error — never a
 * silent restart from the first page, which would re-deliver
 * rows as if new. Both tuple parts must be integers and the id
 * a real serial id.
 */
export function decodeBrowserBookmarkCursor(
  value: string | undefined,
): BrowserBookmarkCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<BrowserBookmarkCursor> | null;
  if (
    !cursor ||
    typeof cursor.sortOrder !== 'number' ||
    !Number.isInteger(cursor.sortOrder) ||
    typeof cursor.id !== 'number' ||
    !Number.isInteger(cursor.id) ||
    cursor.id < 1
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { sortOrder: cursor.sortOrder, id: cursor.id };
}
