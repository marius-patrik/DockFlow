import type { CadPreferences } from '../cad-types';

/** Viewport pixel-ratio cap from graphics quality (stock high = 2). */
export function cadPixelRatio(prefs: CadPreferences, devicePixelRatio: number): number {
  const cap = prefs.graphicsQuality === 'low' ? 1 : prefs.graphicsQuality === 'medium' ? 1.5 : 2;
  return Math.min(devicePixelRatio || 1, cap);
}
