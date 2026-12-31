import type { VectorPreferences } from './workspace';

export function vectorGuideColor(prefs: VectorPreferences, docColor: string): string {
  const value = prefs.guidesGrid.guideColor;
  return value !== '#4dabf7' && /^#[0-9a-f]{6}$/i.test(value) ? value : docColor;
}
