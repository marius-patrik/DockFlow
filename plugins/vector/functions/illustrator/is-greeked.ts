import type { VectorPreferences } from './workspace';

/** Type greeking: text below the threshold renders as grey bars. */
export const isGreeked = (prefs: VectorPreferences, fontSizePt: number): boolean =>
  prefs.type.greekingBelow > 0 && fontSizePt < prefs.type.greekingBelow;
