import type { AutomixTrack, TransitionPlan } from './music-automix';
import { scoreTransition } from './score-transition';

/** Ranked harmonic next-track candidates for one seed track. */
export function harmonicNext(
  seed: AutomixTrack,
  tracks: AutomixTrack[],
  limit = 10,
): { track: AutomixTrack; transition: TransitionPlan }[] {
  return tracks
    .filter((track) => track.id !== seed.id)
    .map((track) => ({ track, transition: scoreTransition(seed, track) }))
    .sort((a, b) => b.transition.score - a.transition.score || a.track.id - b.track.id)
    .slice(0, Math.max(0, limit));
}
