import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one browser-history
 * page (database.md §22). Rows arrive `(last_visited_at, id)`
 * descending, so the cursor carries that tuple and concurrent
 * visits cannot shift a page the way OFFSET would. An exact
 * page-size result ends with `nextCursor: null`.
 */
export function browserHistoryKeysetPage<Row extends { id: number; lastVisitedAt: Date }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.lastVisitedAt.toISOString(), id: String(last.id) })
        : null,
  };
}
