import type { VectorPreferences } from './workspace';

export const historyCap = (prefs: VectorPreferences): number =>
  Math.max(1, Math.round(prefs.performance.historyStates));
