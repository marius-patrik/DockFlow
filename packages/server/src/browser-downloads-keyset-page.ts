import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * browser-downloads page (database.md §22). Rows arrive
 * `(created_at, id)` descending, so the cursor carries that tuple
 * and concurrent downloads cannot shift a page the way OFFSET
 * would. An exact page-size result ends with `nextCursor: null`.
 */
export function browserDownloadsKeysetPage<Row extends { id: number; createdAt: Date }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.createdAt.toISOString(), id: String(last.id) })
        : null,
  };
}
