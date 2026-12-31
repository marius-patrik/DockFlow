import { isLosslessFormat } from '@dockflow/lib/music-formats';
import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';

export function playlistStats(tracks: ExportableTrack[]): {
  count: number;
  totalDurationMs: number;
  totalSizeBytes: number;
  losslessCount: number;
  artworkUrls: string[];
} {
  const artworkUrls: string[] = [];
  for (const track of tracks) {
    if (track.artworkUrl && !artworkUrls.includes(track.artworkUrl)) {
      artworkUrls.push(track.artworkUrl);
      if (artworkUrls.length >= 4) break;
    }
  }
  return {
    count: tracks.length,
    totalDurationMs: tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0),
    totalSizeBytes: tracks.reduce((sum, track) => sum + (track.sizeBytes ?? 0), 0),
    losslessCount: tracks.filter((track) => isLosslessFormat(track.format)).length,
    artworkUrls,
  };
}
