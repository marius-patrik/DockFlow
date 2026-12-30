import { encodeBrowserBookmarkCursor } from './encode-browser-bookmark-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one bookmarks
 * page (database.md §22): the extra row only proves another
 * page exists, and `nextCursor` carries the `(sort_order, id)`
 * tuple of the last returned row so the next fetch resumes
 * strictly after it — no overlap, no gap, stable under equal
 * sort_order because id breaks the tie. An exact page-size
 * result (no probe row) and an empty page both end with
 * `nextCursor: null`.
 */
export function browserBookmarkKeysetPage<Row extends { id: number; sortOrder: number }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeBrowserBookmarkCursor({ sortOrder: last.sortOrder, id: last.id })
        : null,
  };
}
