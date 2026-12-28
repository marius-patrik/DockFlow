/**
 * Brush engine (parity §11): pure geometry shared by the panel, the
 * renderer, SVG export and the server router. A brush stroke is live
 * data (stroke item + brushId); expansion evaluates it to filled path
 * nodes. Variation randomness is seeded from path geometry, so the
 * same stroke renders identically everywhere and on every reload.
 */

export type { PathSample } from './brushes/part-01';
/** Split into declaration parts under ./brushes/ so no single file is a god-file. */
export {
  bristleSubpaths,
  calligraphicSubpaths,
  colorizeAppearance,
  sampleSubpath,
  seededUnit,
  subpathLength,
  WIDTH_PROFILES,
  widthAt,
  widthOutlineSubpaths,
} from './brushes/part-01';
export {
  applyBrush,
  artworkFromNodes,
  createBrush,
  deleteUnusedBrushes,
  distanceAtPosition,
  expandBrushStrokes,
  expandStrokeItem,
  nearestPathPosition,
  setWidthPoints,
  usedBrushIds,
} from './brushes/part-02';
