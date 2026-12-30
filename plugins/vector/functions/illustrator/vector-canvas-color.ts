import type { VectorPreferences } from './workspace';

/** Canvas surround colour (stock #2b2b2e). */
export function vectorCanvasColor(prefs: VectorPreferences): string {
  const value = prefs.userInterface.canvasColor;
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#2b2b2e';
}
