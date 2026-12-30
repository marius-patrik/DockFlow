import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one illustrator
 * documents page (database.md §22). Rows arrive
 * `(updated_at, id)` descending. Trashed documents are filtered
 * from `items`, but `nextCursor` still carries the tuple of the
 * last row of the unfiltered page, so a page of trashed rows
 * advances the cursor instead of re-delivering the same rows or
 * hiding the rows behind them. An exact page-size result ends
 * with `nextCursor: null`.
 */
export function illustratorKeysetPage<Row extends { id: number; updatedAt: Date }>(
  rows: Row[],
  limit: number,
  trashedIds: ReadonlySet<number>,
): { items: Row[]; nextCursor: string | null } {
  const pageRows = rows.slice(0, limit);
  const last = pageRows[pageRows.length - 1];
  return {
    items: pageRows.filter((row) => !trashedIds.has(row.id)),
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.updatedAt.toISOString(), id: String(last.id) })
        : null,
  };
}
