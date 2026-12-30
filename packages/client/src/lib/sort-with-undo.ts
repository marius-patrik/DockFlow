import type { PlaylistSortUndo } from './music-playlist-depth';
import { type ExportableTrack, type PlaylistSortField } from '@dockflow/plugin-music/functions/music-playlist-tools';
import { sortPlaylistTracks } from './sort-playlist-tracks';

/** Permanent sort plus the undo snapshot that restores prior order. */
export function sortWithUndo(
  tracks: ExportableTrack[],
  field: PlaylistSortField,
  direction: 'asc' | 'desc' = 'asc',
  at = new Date().toISOString(),
): { trackIds: number[]; undo: PlaylistSortUndo } {
  return {
    trackIds: sortPlaylistTracks(tracks, field, direction).map((track) => track.id),
    undo: { trackIds: tracks.map((track) => track.id), field, direction, at },
  };
}
