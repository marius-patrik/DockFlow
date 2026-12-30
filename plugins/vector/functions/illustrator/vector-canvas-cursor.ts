import type { VectorPreferences } from './workspace';

/** Precise-cursors preference forces a crosshair over the canvas. */
export function vectorCanvasCursor(
  prefs: VectorPreferences,
  toolCursor: string | undefined,
): string | undefined {
  return prefs.general.preciseCursors ? 'crosshair' : toolCursor;
}
