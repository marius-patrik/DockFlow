import type { DiscoveryTrack } from './music-discovery';

/** Audio-feature neighbours of a seed track (tempo/energy/key similarity). */
export function audioFeatureNeighbours(
  tracks: DiscoveryTrack[],
  seedTrackId: number,
  limit = 12,
): Array<{ track: DiscoveryTrack; score: number }> {
  const seed = tracks.find((track) => track.id === seedTrackId);
  if (!seed) return [];
  const results = [];
  for (const track of tracks) {
    if (track.id === seed.id) continue;
    let score = 0;
    let parts = 0;
    if (seed.energy != null && track.energy != null) {
      score += 30 * (1 - Math.abs(seed.energy - track.energy));
      parts += 1;
    }
    if (seed.danceability != null && track.danceability != null) {
      score += 20 * (1 - Math.abs(seed.danceability - track.danceability));
      parts += 1;
    }
    if (seed.valence != null && track.valence != null) {
      score += 20 * (1 - Math.abs(seed.valence - track.valence));
      parts += 1;
    }
    if (seed.bpm && track.bpm) {
      const folded = Math.min(
        Math.abs(seed.bpm - track.bpm),
        Math.abs(seed.bpm - track.bpm * 2),
        Math.abs(seed.bpm * 2 - track.bpm),
      );
      score += 20 * Math.max(0, 1 - folded / 40);
      parts += 1;
    }
    if (seed.musicalKey && track.musicalKey && seed.musicalKey === track.musicalKey) {
      score += 10;
      parts += 1;
    }
    if (parts > 0 && score > 0) results.push({ track, score: Math.round(score * 10) / 10 });
  }
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, Math.max(1, Math.min(50, limit)));
}
