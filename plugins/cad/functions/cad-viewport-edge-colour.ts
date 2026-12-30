import type { CadPreferences } from '../cad-types';

/** Edge colour override; blank/invalid keeps stock #27272a. */
export function cadViewportEdgeColour(prefs: CadPreferences): string {
  return /^#[0-9a-f]{6}$/i.test(prefs.viewportEdgeColour) ? prefs.viewportEdgeColour : '#27272a';
}
