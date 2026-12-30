import type { HealthTrack, RelinkCandidate, RelinkSuggestion } from './music-library-health';
import { foldKey } from './music-library-health-fold-key';

/** Ranks candidate files for a missing track; score 0 candidates drop out. */
export function relinkSuggestions(
  track: HealthTrack,
  candidates: RelinkCandidate[],
): RelinkSuggestion[] {
  const title = foldKey(track.title);
  const artist = foldKey(track.artist);
  return candidates
    .map((candidate) => {
      const name = foldKey(candidate.objectName.replace(/\.[a-z0-9]+$/i, ''));
      let score = 0;
      const reasons: string[] = [];
      if (title && name.includes(title)) {
        score += 50;
        reasons.push('filename contains title');
      }
      if (artist && name.includes(artist)) {
        score += 30;
        reasons.push('filename contains artist');
      }
      if (track.sizeBytes && candidate.sizeBytes === track.sizeBytes) {
        score += 40;
        reasons.push('exact size match');
      }
      if (
        track.durationMs &&
        candidate.durationMs &&
        Math.abs(candidate.durationMs - track.durationMs) <= 2000
      ) {
        score += 30;
        reasons.push('duration match');
      }
      return { ...candidate, score, reasons };
    })
    .filter((suggestion) => suggestion.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
