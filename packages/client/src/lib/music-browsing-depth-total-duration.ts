import type { BrowsingTrack } from './music-browsing-depth';

export function totalDuration(tracks: BrowsingTrack[]): number {
  return tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0);
}
