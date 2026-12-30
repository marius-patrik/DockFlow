import { explicitBadge } from './explicit-badge';
import type { EnrichmentPlay, EnrichmentTrack, PopularTrack } from './music-enrichment';

export function trackPopularity(
  tracks: EnrichmentTrack[],
  plays: EnrichmentPlay[],
  limit = 25,
): PopularTrack[] {
  const playCounts = new Map<number, number>();
  for (const play of plays) {
    if (play.trackId !== null)
      playCounts.set(play.trackId, (playCounts.get(play.trackId) ?? 0) + 1);
  }
  const maxPlays = Math.max(1, ...playCounts.values());
  return tracks
    .map((track) => {
      const count = playCounts.get(track.id) ?? 0;
      const playScore = (Math.log1p(count) / Math.log1p(maxPlays)) * 85;
      const score = Math.min(
        100,
        Math.round(playScore + (track.favourite ? 8 : 0) + track.rating * 1.4),
      );
      return { track, plays: count, score, badge: explicitBadge(track.title, track.album) };
    })
    .filter((entry) => entry.plays > 0 || entry.track.favourite || entry.track.rating > 0)
    .sort((a, b) => b.score - a.score || b.plays - a.plays)
    .slice(0, limit);
}
