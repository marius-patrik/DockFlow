import type { VectorPreferences } from './workspace';

/** Grid behind artwork unless preference or document puts it in front. */
export function vectorGridInFront(prefs: VectorPreferences, docInFront: boolean): boolean {
  return !prefs.guidesGrid.gridsInBack || docInFront;
}
