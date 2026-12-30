import type { VectorPreferences } from './workspace';

export function vectorSmartGuideColor(prefs: VectorPreferences): string {
  const value = prefs.guidesGrid.smartGuideColor;
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#e8590c';
}
