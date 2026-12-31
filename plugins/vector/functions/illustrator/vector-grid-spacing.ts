import type { VectorPreferences } from './workspace';

export function vectorGridSpacing(prefs: VectorPreferences, docSpacing: number): number {
  const value = prefs.guidesGrid.gridlineEvery;
  return value !== 36 && value > 0 ? value : docSpacing;
}
