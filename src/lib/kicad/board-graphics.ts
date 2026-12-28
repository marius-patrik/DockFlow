/**
 * Board graphics engine (slice 25, §5 Board graphics and outline): graphic
 * creation/normalisation for every kind on any layer, Edge.Cuts outline
 * analysis and sources (DXF, footprint courtyard, graphic conversion),
 * dimension value/geometry (aligned/orthogonal/leader/radial/angular),
 * Code 39 + EAN-13 barcode encoding (QR matrix comes from the server),
 * stackup/drill tables, origin markers and plot expansion. Pure functions;
 * the same engine backs the panel and `kicad.graphics.*` MCP tools.
 */

export type { DimensionGeometry, OutlineReport } from './board-graphics/part-01';
/** Split into declaration parts under ./board-graphics/ so no single file is a god-file. */
export {
  analyseOutline,
  arcCircle,
  arcPoints,
  barcodeModules,
  code39Modules,
  convertGraphicToOutline,
  createGraphic,
  dimensionGeometry,
  drillTable,
  ean13Modules,
  normalizeDimension,
  normalizeGraphic,
  outlineFromFootprint,
  outlineFromGraphics,
  stackupTable,
} from './board-graphics/part-01';
export {
  expandGraphicForPlot,
  GRAPHIC_KINDS,
  GRAPHIC_LAYERS,
  originMarkers,
} from './board-graphics/part-02';
