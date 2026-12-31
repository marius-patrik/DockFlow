/** Seek target clamped into [0, duration]; unknown duration clamps at 0. */
export function clampSeek(positionSec: number, durationSec: number): number {
  if (!Number.isFinite(positionSec)) return 0;
  const upper = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : Infinity;
  return Math.min(upper, Math.max(0, positionSec));
}
