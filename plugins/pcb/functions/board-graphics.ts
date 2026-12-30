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
export { analyseOutline } from './board-graphics/analyse-outline';
export { arcPoints } from './board-graphics/arc-points';
export { barcodeModules } from './board-graphics/barcode-modules';
export {
  BOARD_TEXT_FONT_SIZE_MM,
  BOARD_TEXTBOX_FONT_SIZE_MM,
} from './board-graphics/board-graphics-types';
export { code39Modules } from './board-graphics/code39-modules';
export { convertGraphicToOutline } from './board-graphics/convert-graphic-to-outline';
export { createGraphic } from './board-graphics/create-graphic';
export { dimensionGeometry } from './board-graphics/dimension-geometry';
export { drillTable } from './board-graphics/drill-table';
export { ean13Modules } from './board-graphics/ean13-modules';
export { expandGraphicForPlot } from './board-graphics/expand-graphic-for-plot';
export { GRAPHIC_KINDS, GRAPHIC_LAYERS } from './board-graphics/graphic-kinds';
export { normalizeGraphic } from './board-graphics/normalize-graphic';
export { originMarkers } from './board-graphics/origin-markers';
export { outlineFromFootprint } from './board-graphics/outline-from-footprint';
export { outlineFromGraphics } from './board-graphics/outline-from-graphics';
export { stackupTable } from './board-graphics/stackup-table';
