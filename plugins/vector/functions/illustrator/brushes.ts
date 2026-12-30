/**
 * Brush engine (parity §11): pure geometry shared by the panel, the
 * renderer, SVG export and the server router. A brush stroke is live
 * data (stroke item + brushId); expansion evaluates it to filled path
 * nodes. Variation randomness is seeded from path geometry, so the
 * same stroke renders identically everywhere and on every reload.
 */

/** Split into declaration parts under ./brushes/ so no single file is a god-file. */
export {
  calligraphicSubpaths,
  seededUnit,
  WIDTH_PROFILES,
  widthAt,
  widthOutlineSubpaths,
} from './brushes/part-01';
export {
  applyBrush,
  createBrush,
  deleteUnusedBrushes,
  distanceAtPosition,
  expandBrushStrokes,
  expandStrokeItem,
  nearestPathPosition,
  setWidthPoints,
} from './brushes/part-02';
export { unusedBrushIds } from './unused-brush-ids';
