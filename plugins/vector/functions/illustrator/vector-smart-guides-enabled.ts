import type { VectorPreferences } from './workspace';

export function vectorSmartGuidesEnabled(
  prefs: VectorPreferences,
  drawingEnabled: boolean,
): boolean {
  return prefs.guidesGrid.smartGuides && drawingEnabled;
}
