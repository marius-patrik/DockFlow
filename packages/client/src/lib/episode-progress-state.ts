/**
 * Episode progress rule: played once ≥95% heard or ≤30s remain;
 * in-progress between 10s in and played; otherwise unplayed.
 */
export function episodeProgressState(
  positionSec: number,
  durationSec: number | null,
  played: boolean,
): 'played' | 'in-progress' | 'unplayed' {
  if (played) return 'played';
  if (durationSec && durationSec > 0) {
    if (positionSec / durationSec >= 0.95 || durationSec - positionSec <= 30) return 'played';
  }
  return positionSec >= 10 ? 'in-progress' : 'unplayed';
}
