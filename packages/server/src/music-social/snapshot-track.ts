import type { SharedTrackSnapshot } from '@dockflow/plugin-music/functions/music-social';
import type { TrackRow } from './social-types';

export function snapshotTrack(row: TrackRow): SharedTrackSnapshot {
  return {
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationMs: row.durationMs,
    isrc: row.isrc,
    artworkUrl: row.artworkUrl,
    previewUrl: row.previewUrl,
    genre: row.genre,
    year: row.year,
  };
}
