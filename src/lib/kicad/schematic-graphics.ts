/**
 * Schematic graphics, page setup and plot (slice 32): text/text boxes,
 * graphic shapes, images, tables, drawing-sheet frame + title block, and
 * SVG/PDF/DXF/HPGL/PostScript schematic plots. Pure functions; KiCad node
 * heads round-trip through parse/serialize in schematic.ts.
 */

/** Split into declaration parts under ./schematic-graphics/ so no single file is a god-file. */
export {
  PAPER_SIZES_MM,
  defaultPageSetup,
  normalizePageSetup,
  pageDimensions,
  drawingSheetFrame,
  GRAPHIC_HEADS,
  parseGraphic,
  graphicToSexpr,
  pageSetupToSexpr,
  parsePageSetup,
} from './schematic-graphics/part-01';
export type {
  GraphicTextStyle,
  GraphicStroke,
  GraphicFill,
  TableCell,
  SchematicGraphic,
  TitleBlockFields,
  PageSetup,
  GraphicOp,
} from './schematic-graphics/part-01';
export { applyGraphicOp, graphicHyperlinks, plotSchematic } from './schematic-graphics/part-02';
export type { PlotSheetOptions } from './schematic-graphics/part-02';
