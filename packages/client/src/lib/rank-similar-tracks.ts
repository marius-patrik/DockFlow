import type { SimilarTrack } from '@dockflow/plugin-music/functions/music-settings-depth';
import { similarTrackScore } from './similar-track-score';

/**
 * Rank autoplay candidates against the seed tracks (the tail of the
 * queue). Seeds and excluded ids never return; best seed score wins;
 * deterministic title/id tie-break.
 */
export function rankSimilarTracks<T extends SimilarTrack>(
  seeds: readonly SimilarTrack[],
  candidates: readonly T[],
  options: { excludeIds?: readonly number[]; limit?: number } = {},
): Array<{ track: T; score: number; reasons: string[] }> {
  const excluded = new Set([...(options.excludeIds ?? []), ...seeds.map((seed) => seed.id)]);
  const limit = Math.max(1, Math.min(50, options.limit ?? 20));
  const ranked: Array<{ track: T; score: number; reasons: string[] }> = [];
  for (const candidate of candidates) {
    if (excluded.has(candidate.id)) continue;
    let best = { score: 0, reasons: [] as string[] };
    for (const seed of seeds) {
      const scored = similarTrackScore(seed, candidate);
      if (scored.score > best.score) best = scored;
    }
    if (seeds.length === 0) {
      best = {
        score: 1 + (candidate.favourite ? 3 : 0) + Math.min(5, Math.max(0, candidate.rating ?? 0)),
        reasons: ['from your library'],
      };
    }
    if (best.score > 0) ranked.push({ track: candidate, ...best });
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score || a.track.title.localeCompare(b.track.title) || a.track.id - b.track.id,
  );
  return ranked.slice(0, limit);
}
