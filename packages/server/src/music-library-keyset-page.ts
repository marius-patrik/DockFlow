import { encodeMusicLibraryCursor, type MusicLibrarySort } from './encode-music-library-cursor';

export interface MusicLibraryKeysetRow {
  id: number;
  title: string;
  artist: string;
  album: string;
  createdAt: Date;
}

/**
 * Slice a `limit + 1` keyset probe fetch into one `music.libraryPage`
 * page (database.md §22): the probe row only proves another page
 * exists, and `nextCursor` carries the `(sort key, id)` tuple of the
 * last returned row so the next fetch resumes strictly after it —
 * no overlap, no gap, and concurrent inserts cannot shift the page
 * the way OFFSET did. An exact page-size result ends with
 * `nextCursor: null`.
 */
export function musicLibraryKeysetPage<Row extends MusicLibraryKeysetRow>(
  rows: Row[],
  limit: number,
  sort: MusicLibrarySort,
): { tracks: Row[]; nextCursor: string | null } {
  const tracks = rows.slice(0, limit);
  const last = tracks[tracks.length - 1];
  const key = sort === 'dateAdded' ? last?.createdAt.toISOString() : last?.[sort];
  return {
    tracks,
    nextCursor:
      rows.length > limit && last && key !== undefined
        ? encodeMusicLibraryCursor({ sort, key, id: last.id })
        : null,
  };
}
