import { encodeKeysetCursor, type KeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one workspace list
 * page (database.md §22). Rows arrive `(created_at, id)` ascending,
 * so `nextCursor` carries that tuple of the last returned row and
 * the next fetch resumes strictly after it — no overlap, no gap,
 * and concurrent inserts cannot shift a page the way OFFSET would.
 * An exact page-size result ends with `nextCursor: null`. The
 * cursor tuple comes from the caller because each list names its
 * sort key differently (`id`, `userId`/`joinedAt`).
 */
export function workspaceKeysetPage<Row>(
  rows: Row[],
  limit: number,
  cursorOf: (row: Row) => KeysetCursor,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: rows.length > limit && last ? encodeKeysetCursor(cursorOf(last)) : null,
  };
}
