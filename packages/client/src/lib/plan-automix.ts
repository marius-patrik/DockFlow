import type { AutomixPlan, AutomixTrack, EnergyArc, TransitionPlan } from './music-automix';
import { foldArtist } from './music-automix-fold-artist';
import { scoreTransition } from './score-transition';

/**
 * Greedy harmonic ordering from a seed (or the highest-energy favourite
 * when no seed): each step takes the best-scoring remaining track,
 * penalising same-artist repeats inside the spacing window. Fully
 * deterministic — ties break by favourite, rating, then id.
 */
export function planAutomix(
  tracks: AutomixTrack[],
  options: {
    seedId?: number | null;
    length?: number;
    arc?: EnergyArc;
    artistSpacing?: number;
  } = {},
): AutomixPlan {
  const length = Math.max(0, Math.min(options.length ?? 20, tracks.length));
  const arc = options.arc ?? 'build';
  const spacing = options.artistSpacing ?? 3;
  const pool = [...tracks];
  if (!length) return { tracks: [], transitions: [], averageScore: 0, totalDurationMs: 0 };

  let seedIndex = pool.findIndex((track) => track.id === options.seedId);
  if (seedIndex < 0) {
    seedIndex = pool.reduce(
      (best, track, index) =>
        (track.favourite ? 1 : 0) * 2 + (track.energy ?? 0) >
        (pool[best]?.favourite ? 1 : 0) * 2 + (pool[best]?.energy ?? 0)
          ? index
          : best,
      0,
    );
  }
  const ordered = [pool.splice(seedIndex, 1)[0] as AutomixTrack];
  const transitions: TransitionPlan[] = [];

  while (ordered.length < length && pool.length) {
    const from = ordered[ordered.length - 1] as AutomixTrack;
    const recentArtists = ordered.slice(-spacing).map((track) => foldArtist(track.artist));
    let bestIndex = 0;
    let bestRank = -Infinity;
    let bestPlan: TransitionPlan | null = null;
    pool.forEach((candidate, index) => {
      const plan = scoreTransition(from, candidate, {
        arc,
        position: ordered.length,
        length,
      });
      let rank = plan.score;
      if (candidate.artist && recentArtists.includes(foldArtist(candidate.artist))) rank -= 25;
      if (candidate.favourite) rank += 3;
      rank += (candidate.rating ?? 0) * 0.5;
      rank -= index * 0.0001; // stable, deterministic tie-break
      if (rank > bestRank) {
        bestRank = rank;
        bestIndex = index;
        bestPlan = plan;
      }
    });
    ordered.push(pool.splice(bestIndex, 1)[0] as AutomixTrack);
    if (bestPlan) transitions.push(bestPlan);
  }

  return {
    tracks: ordered,
    transitions,
    averageScore: transitions.length
      ? Math.round(transitions.reduce((sum, t) => sum + t.score, 0) / transitions.length)
      : 0,
    totalDurationMs: ordered.reduce((sum, track) => sum + (track.durationMs ?? 0), 0),
  };
}
