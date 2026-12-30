import type { VectorPreferences } from './workspace';

/**
 * General preferences (§23): the transform defaults a dialog opens
 * with. `scaleStrokes` seeds "Scale strokes & effects",
 * `transformPatternTiles` seeds "Transform pattern tiles" (passed as
 * the dialog transform's transformFills option), and
 * `usePreviewBounds` seeds the align bounds mode (preview stroke
 * bounds instead of geometric). Only an explicit true enables a
 * default, so a corrupt catalogue value falls back to off/geometric
 * rather than silently changing transform behaviour.
 */
export interface VectorTransformDefaults {
  scaleStrokes: boolean;
  transformPatternTiles: boolean;
  alignBounds: 'preview' | 'geometric';
}

export function resolveVectorTransformDefaults(prefs: VectorPreferences): VectorTransformDefaults {
  return {
    scaleStrokes: prefs.general.scaleStrokes === true,
    transformPatternTiles: prefs.general.transformPatternTiles === true,
    alignBounds: prefs.general.usePreviewBounds === true ? 'preview' : 'geometric',
  };
}
