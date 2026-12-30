/**
 * Schematic graphics, page setup and plot (slice 32): text/text boxes,
 * graphic shapes, images, tables, drawing-sheet frame + title block, and
 * SVG/PDF/DXF/HPGL/PostScript schematic plots. Pure functions; KiCad node
 * heads round-trip through parse/serialize in schematic.ts.
 */

export { applyGraphicOp } from './schematic-graphics/apply-graphic-op';
/** Split into declaration parts under ./schematic-graphics/ so no single file is a god-file. */
export { defaultPageSetup } from './schematic-graphics/default-page-setup';
export { drawingSheetFrame } from './schematic-graphics/drawing-sheet-frame';
export { graphicHyperlinks } from './schematic-graphics/graphic-hyperlinks';
export { graphicToSexpr } from './schematic-graphics/graphic-to-sexpr';
export { normalizePageSetup } from './schematic-graphics/normalize-page-setup';
export { pageDimensions } from './schematic-graphics/page-dimensions';
export { pageSetupToSexpr } from './schematic-graphics/page-setup-to-sexpr';
export { parseGraphic } from './schematic-graphics/parse-graphic';
export { parsePageSetup } from './schematic-graphics/parse-page-setup';
export { plotSchematic } from './schematic-graphics/plot-schematic';
export type {
  GraphicOp,
  PageSetup,
  SchematicGraphic,
  TitleBlockFields,
} from './schematic-graphics/schematic-graphics-types';
export {
  GRAPHIC_HEADS,
  PAPER_SIZES_MM,
  SCHEMATIC_TEXT_FONT_SIZE_MM,
} from './schematic-graphics/schematic-graphics-types';
