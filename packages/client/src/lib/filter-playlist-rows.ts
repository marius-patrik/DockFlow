import type { PlaylistRow } from './video-playlist';
import { fold } from './video-playlist-fold';

/** Diacritics-insensitive filter across title/artist/album/target. */
export function filterPlaylistRows(rows: PlaylistRow[], query: string): PlaylistRow[] {
  const needle = fold(query.trim());
  if (!needle) return rows;
  return rows.filter((row) =>
    fold(`${row.title} ${row.artist ?? ''} ${row.album ?? ''} ${row.target}`).includes(needle),
  );
}
