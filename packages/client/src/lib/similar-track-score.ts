import type { SimilarTrack } from '@dockflow/plugin-music/functions/music-settings-depth';
import { foldDiacritics } from '@/lib/fold-diacritics';

const fold = (value: string): string => foldDiacritics(value).trim();

/** Similarity of one candidate to one seed, with plain reasons. */
export function similarTrackScore(
  seed: SimilarTrack,
  candidate: SimilarTrack,
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  if (fold(seed.artist) === fold(candidate.artist) && seed.artist) {
    score += 40;
    reasons.push('same artist');
  }
  if (seed.genre && candidate.genre && fold(seed.genre) === fold(candidate.genre)) {
    score += 25;
    reasons.push('same genre');
  }
  if (seed.year && candidate.year) {
    const decadeGap = Math.abs(Math.floor(seed.year / 10) - Math.floor(candidate.year / 10));
    if (decadeGap === 0) {
      score += 10;
      reasons.push('same decade');
    } else if (decadeGap === 1) score += 4;
  }
  if (seed.bpm && candidate.bpm) {
    const folded = Math.min(
      Math.abs(seed.bpm - candidate.bpm),
      Math.abs(seed.bpm - candidate.bpm * 2),
      Math.abs(seed.bpm * 2 - candidate.bpm),
    );
    const closeness = Math.max(0, 1 - folded / 40);
    score += 15 * closeness;
    if (closeness > 0.8) reasons.push('similar tempo');
  }
  for (const key of ['energy', 'valence', 'danceability'] as const) {
    const a = seed[key];
    const b = candidate[key];
    if (a != null && b != null) score += 8 * (1 - Math.abs(a - b));
  }
  if (seed.musicalKey && candidate.musicalKey && seed.musicalKey === candidate.musicalKey) {
    score += 6;
    reasons.push('same key');
  }
  if (candidate.favourite) score += 3;
  score += Math.min(5, Math.max(0, candidate.rating ?? 0));
  return { score: Math.round(score * 10) / 10, reasons };
}
