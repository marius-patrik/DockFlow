import { buildTasteProfile } from './build-taste-profile';
import { foldDiscoveryText } from './fold-discovery-text';
import type { DiscoveryPlay, DiscoveryTrack, Recommendation } from './music-discovery';

/** Local recommendation engine: affinity + audio-feature fit, explained. */
export function recommendTracks(
  tracks: DiscoveryTrack[],
  plays: DiscoveryPlay[],
  options: {
    limit?: number | undefined;
    nowMs?: number | undefined;
    excludeTrackIds?: number[] | undefined;
  } = {},
): Recommendation[] {
  const taste = buildTasteProfile(tracks, plays);
  const nowMs = options.nowMs ?? Date.now();
  const excluded = new Set(options.excludeTrackIds ?? []);
  const maxArtist = Math.max(1, ...taste.artistPlays.values());
  const maxGenre = Math.max(1, ...taste.genrePlays.values());
  const results: Recommendation[] = [];
  for (const track of tracks) {
    if (excluded.has(track.id)) continue;
    let score = 0;
    const reasons: string[] = [];
    const artistPlays = taste.artistPlays.get(foldDiscoveryText(track.artist)) ?? 0;
    if (artistPlays > 0) {
      score += 34 * (artistPlays / maxArtist);
      reasons.push(`artist:${track.artist}`);
    }
    const genrePlays = taste.genrePlays.get(foldDiscoveryText(track.genre)) ?? 0;
    if (track.genre && genrePlays > 0) {
      score += 20 * (genrePlays / maxGenre);
      reasons.push(`genre:${track.genre}`);
    }
    if (taste.featureCentroid && track.energy != null) {
      const c = taste.featureCentroid;
      const distance =
        Math.abs(track.energy - c.energy) +
        Math.abs((track.danceability ?? c.danceability) - c.danceability) +
        Math.abs((track.valence ?? c.valence) - c.valence) +
        (track.bpm && c.bpm ? Math.min(1, Math.abs(track.bpm - c.bpm) / 80) : 0);
      const fit = Math.max(0, 1 - distance / 2.5);
      score += 22 * fit;
      if (fit > 0.7) reasons.push('audio-features');
    }
    if (track.favourite) {
      score += 10;
      reasons.push('favourite');
    }
    if (track.rating > 0) {
      score += track.rating * 2;
      if (track.rating >= 4) reasons.push('highly-rated');
    }
    const playCount = taste.playCounts.get(track.id) ?? 0;
    if (playCount === 0 && plays.length > 0) {
      score += 18;
      reasons.push('unplayed');
    }
    // Recently played tracks are penalised so "made for you" rotates.
    const lastPlayed = taste.lastPlayedMs.get(track.id);
    if (lastPlayed != null) {
      const ageDays = Math.max(0, (nowMs - lastPlayed) / 86_400_000);
      score -= 30 * Math.exp(-ageDays / 3);
      score -= Math.min(18, playCount * 4);
    }
    // New additions get a small surfacing boost for two weeks.
    const addedAgeDays = Math.max(0, (nowMs - track.createdAtMs) / 86_400_000);
    if (addedAgeDays < 14) score += 6 * (1 - addedAgeDays / 14);
    if (score > 0) results.push({ track, score: Math.round(score * 10) / 10, reasons });
  }
  results.sort((a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title));
  return results.slice(0, Math.max(1, Math.min(100, options.limit ?? 20)));
}
