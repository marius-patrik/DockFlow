import type { VectorPreferences } from './workspace';

export function vectorGridSubdivisions(prefs: VectorPreferences, docValue: number): number {
  const value = Math.round(prefs.guidesGrid.subdivisions);
  return value !== 4 && value >= 1 ? Math.min(100, value) : docValue;
}
