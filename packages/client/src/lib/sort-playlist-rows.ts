import type { PlaylistRow, PlaylistSortKey } from './video-playlist';
import { compareNumber } from './video-playlist-compare-number';
import { compareText } from './video-playlist-compare-text';

/** Stable sort by a table column; nulls stay last, ties keep order. */
export function sortPlaylistRows(
  rows: PlaylistRow[],
  key: PlaylistSortKey,
  direction: 'asc' | 'desc' = 'asc',
): PlaylistRow[] {
  const sign = direction === 'desc' ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      let cmp = 0;
      if (key === 'title') cmp = compareText(a.row.title, b.row.title);
      else if (key === 'artist') cmp = compareText(a.row.artist, b.row.artist);
      else if (key === 'album') cmp = compareText(a.row.album, b.row.album);
      else if (key === 'kind') cmp = compareText(a.row.kind, b.row.kind);
      else if (key === 'duration') cmp = compareNumber(a.row.durationSec, b.row.durationSec);
      else if (key === 'track') cmp = compareNumber(a.row.track, b.row.track);
      else cmp = a.row.rating - b.row.rating;
      // Null-last must not flip with direction.
      const nullish =
        (key === 'duration' && (a.row.durationSec === null || b.row.durationSec === null)) ||
        (key === 'track' && (a.row.track === null || b.row.track === null)) ||
        ((key === 'artist' || key === 'album') &&
          ((key === 'artist' ? a.row.artist : a.row.album) === null ||
            (key === 'artist' ? b.row.artist : b.row.album) === null));
      return (nullish ? cmp : cmp * sign) || a.index - b.index;
    })
    .map((entry) => entry.row);
}
