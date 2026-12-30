import { buildTasteProfile } from './build-taste-profile';
import { foldDiscoveryText } from './fold-discovery-text';
import type { DiscoveryPlay, DiscoveryTrack } from './music-discovery';

export function artistTopTracks(
  tracks: DiscoveryTrack[],
  plays: DiscoveryPlay[],
  artist: string,
  limit = 10,
): Array<{ track: DiscoveryTrack; plays: number }> {
  const taste = buildTasteProfile(tracks, plays);
  return tracks
    .filter((track) => foldDiscoveryText(track.artist) === foldDiscoveryText(artist))
    .map((track) => ({ track, plays: taste.playCounts.get(track.id) ?? 0 }))
    .sort(
      (a, b) =>
        b.plays - a.plays ||
        Number(b.track.favourite) - Number(a.track.favourite) ||
        b.track.rating - a.track.rating ||
        a.track.title.localeCompare(b.track.title),
    )
    .slice(0, Math.max(1, Math.min(50, limit)));
}
