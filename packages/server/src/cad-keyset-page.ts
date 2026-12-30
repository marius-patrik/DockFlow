import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one CAD designs
 * page (database.md §22). Rows arrive `(updated_at, id)`
 * descending. Hidden rows (trashed, recovery, version and
 * collaboration snapshots) are filtered from `items`, but
 * `nextCursor` still carries the tuple of the last row of the
 * unfiltered page, so a page of hidden rows advances the cursor
 * instead of re-delivering the same rows or hiding the rows
 * behind them. An exact page-size result ends with
 * `nextCursor: null`.
 */
export function cadKeysetPage<Row extends { id: number; updatedAt: Date }>(
  rows: Row[],
  limit: number,
  hiddenIds: ReadonlySet<number>,
): { items: Row[]; nextCursor: string | null } {
  const pageRows = rows.slice(0, limit);
  const last = pageRows[pageRows.length - 1];
  return {
    items: pageRows.filter((row) => !hiddenIds.has(row.id)),
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.updatedAt.toISOString(), id: String(last.id) })
        : null,
  };
}
