/**
 * Brush engine (parity §11): pure geometry shared by the panel, the
 * renderer, SVG export and the server router. A brush stroke is live
 * data (stroke item + brushId); expansion evaluates it to filled path
 * nodes. Variation randomness is seeded from path geometry, so the
 * same stroke renders identically everywhere and on every reload.
 */

/** Split into declaration parts under ./brushes/ so no single file is a god-file. */
export {
  seededUnit,
  sampleSubpath,
  subpathLength,
  widthAt,
  WIDTH_PROFILES,
  widthOutlineSubpaths,
  calligraphicSubpaths,
  bristleSubpaths,
  colorizeAppearance,
} from './brushes/part-01';
export type { PathSample } from './brushes/part-01';
export {
  expandStrokeItem,
  artworkFromNodes,
  createBrush,
  applyBrush,
  usedBrushIds,
  deleteUnusedBrushes,
  expandBrushStrokes,
  nearestPathPosition,
  distanceAtPosition,
  setWidthPoints,
} from './brushes/part-02';
