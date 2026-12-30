/**
 * Brush engine (parity §11): pure geometry shared by the panel, the
 * renderer, SVG export and the server router. A brush stroke is live
 * data (stroke item + brushId); expansion evaluates it to filled path
 * nodes. Variation randomness is seeded from path geometry, so the
 * same stroke renders identically everywhere and on every reload.
 */

export { applyBrush } from './brushes/apply-brush';
export { WIDTH_PROFILES } from './brushes/brush-types';
/** Split into declaration parts under ./brushes/ so no single file is a god-file. */
export { calligraphicSubpaths } from './brushes/calligraphic-subpaths';
export { createBrush } from './brushes/create-brush';
export { deleteUnusedBrushes } from './brushes/delete-unused-brushes';
export { distanceAtPosition } from './brushes/distance-at-position';
export { expandBrushStrokes } from './brushes/expand-brush-strokes';
export { expandStrokeItem } from './brushes/expand-stroke-item';
export { nearestPathPosition } from './brushes/nearest-path-position';
export { seededUnit } from './brushes/seeded-unit';
export { setWidthPoints } from './brushes/set-width-points';
export { widthAt } from './brushes/width-at';
export { widthOutlineSubpaths } from './brushes/width-outline-subpaths';
