/** Resume point: restart near the start/end, otherwise where left off. */
export function episodeResumeSec(positionSec: number, durationSec: number | null): number {
  if (positionSec < 10) return 0;
  if (durationSec && durationSec - positionSec <= 30) return 0;
  return Math.max(0, positionSec - 5);
}
