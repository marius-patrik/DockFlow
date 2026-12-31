import type { ExportableTrack } from '@dockflow/lib/music/music-playlist-tools';
import { normalizeForMatch } from '@dockflow/lib/normalize-for-match';

/** Diacritics-insensitive filter within one playlist. */
export function filterPlaylistTracks<T extends ExportableTrack>(tracks: T[], query: string): T[] {
  const needle = normalizeForMatch(query);
  if (!needle) return tracks;
  return tracks.filter((track) =>
    [track.title, track.artist, track.album, track.genre ?? ''].some((value) =>
      normalizeForMatch(value).includes(needle),
    ),
  );
}
