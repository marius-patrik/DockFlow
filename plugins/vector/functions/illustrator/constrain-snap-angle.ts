import type { VectorPreferences } from './workspace';

/** Snap an angle to the constrain-angle grid (0 = free). */
export function constrainSnapAngle(prefs: VectorPreferences, angle: number): number {
  const step = Math.abs(prefs.general.constrainAngle);
  if (!step || !Number.isFinite(angle)) return angle;
  return Math.round(angle / step) * step;
}
