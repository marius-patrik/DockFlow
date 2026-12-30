import type { VectorPreferences } from './workspace';

/** Arrow-key nudge distance; Shift multiplies by 10 (Illustrator). */
export const nudgeDistance = (prefs: VectorPreferences, shift: boolean): number =>
  prefs.general.keyboardIncrement * (shift ? 10 : 1);
