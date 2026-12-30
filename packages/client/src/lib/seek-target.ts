/** Seek target in seconds, clamped to [0, duration] when duration is known. */
export function seekTarget(currentSec: number, deltaSec: number, durationSec: number): number {
  const target = Math.max(0, currentSec + deltaSec);
  return Number.isFinite(durationSec) && durationSec > 0 ? Math.min(target, durationSec) : target;
}
