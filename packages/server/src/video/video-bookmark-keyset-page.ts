import { encodeVideoBookmarkCursor } from './encode-video-bookmark-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one
 * video-bookmarks page (database.md §22). `nextCursor`
 * carries the `(position_sec, id)` tuple of the last
 * returned row whenever the probe row exists beyond it; an
 * exact fit and an empty page end with `nextCursor: null`.
 */
export function videoBookmarkKeysetPage<Row extends { id: number; positionSec: number }>(
  rows: Row[],
  limit: number,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? encodeVideoBookmarkCursor({ positionSec: last.positionSec, id: last.id })
        : null,
  };
}
