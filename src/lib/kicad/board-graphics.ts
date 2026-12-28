/**
 * Board graphics engine (slice 25, §5 Board graphics and outline): graphic
 * creation/normalisation for every kind on any layer, Edge.Cuts outline
 * analysis and sources (DXF, footprint courtyard, graphic conversion),
 * dimension value/geometry (aligned/orthogonal/leader/radial/angular),
 * Code 39 + EAN-13 barcode encoding (QR matrix comes from the server),
 * stackup/drill tables, origin markers and plot expansion. Pure functions;
 * the same engine backs the panel and `kicad.graphics.*` MCP tools.
 */

/** Split into declaration parts under ./board-graphics/ so no single file is a god-file. */
export {
  normalizeGraphic,
  normalizeDimension,
  createGraphic,
  arcCircle,
  arcPoints,
  analyseOutline,
  outlineFromGraphics,
  outlineFromFootprint,
  convertGraphicToOutline,
  dimensionGeometry,
  code39Modules,
  ean13Modules,
  barcodeModules,
  stackupTable,
  drillTable,
} from './board-graphics/part-01';
export type { OutlineReport, DimensionGeometry } from './board-graphics/part-01';
export {
  originMarkers,
  expandGraphicForPlot,
  GRAPHIC_KINDS,
  GRAPHIC_LAYERS,
} from './board-graphics/part-02';
