import { encodeTupleCursor, type TupleCursor } from './encode-tuple-cursor';
import { keysetPage } from './keyset-page';

/**
 * Keyset page over a fully materialised, already sorted set
 * (database.md §22) — for list APIs whose filter/sort runs in
 * memory (search, smart rules, computed state). Rows resume
 * strictly after the cursor tuple in the set's sort direction;
 * `keyOf` returns the sort key as a comparable string (ISO
 * timestamps and zero-padded numbers compare correctly) plus the
 * unique id tie-break. Malformed cursors are refused by the
 * caller's `requireTupleCursor` before this runs.
 */
export function sortedKeysetPage<Row>(
  sortedRows: Row[],
  options: {
    cursor: TupleCursor | null;
    limit: number;
    direction: 'asc' | 'desc';
    keyOf: (row: Row) => TupleCursor;
  },
): { items: Row[]; nextCursor: string | null } {
  const { cursor, limit, direction, keyOf } = options;
  const after = cursor
    ? sortedRows.filter((row) => {
        const tuple = keyOf(row);
        const cmp = tuple.key.localeCompare(cursor.key) || tuple.id.localeCompare(cursor.id);
        return direction === 'asc' ? cmp > 0 : cmp < 0;
      })
    : sortedRows;
  return keysetPage(after.slice(0, limit + 1), limit, keyOf, encodeTupleCursor);
}
