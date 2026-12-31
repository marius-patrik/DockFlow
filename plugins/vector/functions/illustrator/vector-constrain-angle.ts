import type { VectorPreferences } from './workspace';

/** Constrain angle: non-zero preference wins over drawing options. */
export function vectorConstrainAngle(prefs: VectorPreferences, drawingAngle: number): number {
  return prefs.general.constrainAngle !== 0 ? prefs.general.constrainAngle : drawingAngle;
}
