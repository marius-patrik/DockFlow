import { encodeKeysetCursor } from './encode-keyset-cursor';

/**
 * Slice a `limit + 1` keyset probe fetch into one music-playlist
 * page (database.md §22): rows arrive oldest-first on
 * `(created_at, id)` including trashed playlists, so the probe row
 * proves a next page exists and `nextCursor` carries the tuple of
 * the last fetched row — the next fetch resumes strictly after it,
 * with no overlap and no gap even when playlists are created,
 * trashed or restored between pages. Trashed rows are excluded
 * from `items` after slicing, so a page of only trashed playlists
 * returns empty items with a live cursor and paging still
 * progresses. An exact page-size result ends with
 * `nextCursor: null`.
 */
export function musicPlaylistsKeysetPage<Row extends { id: number; createdAt: Date }>(
  rows: Row[],
  limit: number,
  isVisible: (row: Row) => boolean,
): { items: Row[]; nextCursor: string | null } {
  const fetched = rows.slice(0, limit);
  const last = fetched[fetched.length - 1];
  return {
    items: fetched.filter(isVisible),
    nextCursor:
      rows.length > limit && last
        ? encodeKeysetCursor({ createdAt: last.createdAt.toISOString(), id: String(last.id) })
        : null,
  };
}
