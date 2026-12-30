import type { CadPreferences } from '../cad-types';

/** Viewport background override; blank/invalid keeps the design/theme value. */
export function cadViewportBackground(prefs: CadPreferences, fallback: string): string {
  return /^#[0-9a-f]{6}$/i.test(prefs.viewportBackground) ? prefs.viewportBackground : fallback;
}
