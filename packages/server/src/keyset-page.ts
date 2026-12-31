import { encodeKeysetCursor, type KeysetCursor } from './encode-keyset-cursor';

/**
 * Slice one keyset page from `limit + 1` probed rows
 * (database.md §22): the probe row only proves a next page exists
 * and is never returned; the cursor is the sort tuple of the last
 * returned row, and an exact page-size result ends with
 * `nextCursor: null`. Callers order + filter in SQL (or sort a
 * fully materialised set) and pass the tuple extractor.
 */
export function keysetPage<Row, Cursor = KeysetCursor>(
  probedRows: Row[],
  limit: number,
  cursorOf: (row: Row) => Cursor,
  encode: (cursor: Cursor) => string = encodeKeysetCursor as (cursor: Cursor) => string,
): { items: Row[]; nextCursor: string | null } {
  const items = probedRows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: probedRows.length > limit && last ? encode(cursorOf(last)) : null,
  };
}
