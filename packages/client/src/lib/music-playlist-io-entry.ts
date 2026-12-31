import type { PlaylistEntry } from '@dockflow/plugin-music/functions/music-playlist-io';

export function entry(partial: Partial<PlaylistEntry>): PlaylistEntry {
  return {
    title: (partial.title ?? '').trim(),
    artist: (partial.artist ?? '').trim(),
    album: (partial.album ?? '').trim(),
    durationMs:
      partial.durationMs != null && Number.isFinite(partial.durationMs) && partial.durationMs > 0
        ? Math.round(partial.durationMs)
        : null,
    isrc: partial.isrc?.trim() ? partial.isrc.trim().toUpperCase() : null,
    location: partial.location?.trim() ? partial.location.trim() : null,
  };
}
