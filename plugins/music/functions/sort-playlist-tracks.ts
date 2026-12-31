import type {
  ExportableTrack,
  PlaylistSortField,
} from '@dockflow/plugin-music/functions/music-playlist-tools';
import { normalizeForMatch } from './normalize-for-match';

/** Permanent playlist reorder by a field; stable for equal keys. */
export function sortPlaylistTracks<T extends ExportableTrack>(
  tracks: T[],
  field: PlaylistSortField,
  direction: 'asc' | 'desc' = 'asc',
): T[] {
  const sign = direction === 'desc' ? -1 : 1;
  const text = (value: string | undefined) => normalizeForMatch(value ?? '');
  const number = (value: number | null | undefined) =>
    value == null || !Number.isFinite(value) ? Number.POSITIVE_INFINITY : value;
  return tracks
    .map((track, index) => ({ track, index }))
    .sort((a, b) => {
      let compared = 0;
      switch (field) {
        case 'artist':
          compared =
            text(a.track.artist).localeCompare(text(b.track.artist)) ||
            text(a.track.album).localeCompare(text(b.track.album)) ||
            text(a.track.title).localeCompare(text(b.track.title));
          break;
        case 'album':
          compared =
            text(a.track.album).localeCompare(text(b.track.album)) ||
            text(a.track.title).localeCompare(text(b.track.title));
          break;
        case 'year':
          compared = number(a.track.year) - number(b.track.year);
          break;
        case 'duration':
          compared = number(a.track.durationMs) - number(b.track.durationMs);
          break;
        case 'rating':
          compared = number(b.track.rating) - number(a.track.rating);
          break;
        case 'bpm':
          compared = number(a.track.bpm) - number(b.track.bpm);
          break;
        case 'genre':
          compared =
            text(a.track.genre).localeCompare(text(b.track.genre)) ||
            text(a.track.title).localeCompare(text(b.track.title));
          break;
        default:
          compared = text(a.track.title).localeCompare(text(b.track.title));
      }
      return compared !== 0 ? compared * sign : a.index - b.index;
    })
    .map(({ track }) => track);
}
