import { foldDiscoveryText } from './fold-discovery-text';
import type { DiscoveryTrack } from './music-discovery';

/** Similar artists from shared genre + audio-feature centroid distance. */
export function similarArtists(
  tracks: DiscoveryTrack[],
  artist: string,
  limit = 10,
): Array<{ artist: string; score: number; trackCount: number; sharedGenres: string[] }> {
  const targetKey = foldDiscoveryText(artist);
  const byArtist = new Map<string, DiscoveryTrack[]>();
  for (const track of tracks) {
    if (!track.artist) continue;
    const key = foldDiscoveryText(track.artist);
    byArtist.set(key, [...(byArtist.get(key) ?? []), track]);
  }
  const target = byArtist.get(targetKey);
  if (!target) return [];
  const profile = (group: DiscoveryTrack[]) => {
    const genres = new Map<string, number>();
    for (const track of group)
      if (track.genre)
        genres.set(
          foldDiscoveryText(track.genre),
          (genres.get(foldDiscoveryText(track.genre)) ?? 0) + 1,
        );
    const mean = (pick: (track: DiscoveryTrack) => number | null) => {
      const values = group.map(pick).filter((value): value is number => value != null);
      return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    };
    return {
      genres,
      bpm: mean((track) => track.bpm),
      energy: mean((track) => track.energy),
      valence: mean((track) => track.valence),
    };
  };
  const targetProfile = profile(target);
  const results = [];
  for (const [key, group] of byArtist) {
    if (key === targetKey) continue;
    const candidate = profile(group);
    const sharedGenres: string[] = [];
    let genreScore = 0;
    for (const [genre, count] of candidate.genres) {
      if (targetProfile.genres.has(genre)) {
        genreScore += Math.min(count, targetProfile.genres.get(genre) ?? 0);
        sharedGenres.push(
          group.find((track) => foldDiscoveryText(track.genre) === genre)?.genre ?? genre,
        );
      }
    }
    let featureFit = 0;
    let featureCount = 0;
    for (const key2 of ['energy', 'valence'] as const) {
      if (targetProfile[key2] != null && candidate[key2] != null) {
        featureFit += 1 - Math.abs((targetProfile[key2] as number) - (candidate[key2] as number));
        featureCount += 1;
      }
    }
    if (targetProfile.bpm != null && candidate.bpm != null) {
      featureFit += Math.max(0, 1 - Math.abs(targetProfile.bpm - candidate.bpm) / 80);
      featureCount += 1;
    }
    const score = genreScore * 10 + (featureCount ? (featureFit / featureCount) * 30 : 0);
    if (score > 0)
      results.push({
        artist: group[0]?.artist ?? '',
        score: Math.round(score * 10) / 10,
        trackCount: group.length,
        sharedGenres,
      });
  }
  results.sort((a, b) => b.score - a.score || b.trackCount - a.trackCount);
  return results.slice(0, Math.max(1, Math.min(50, limit)));
}
