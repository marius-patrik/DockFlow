/**
 * Schematic graphics, page setup and plot (slice 32): text/text boxes,
 * graphic shapes, images, tables, drawing-sheet frame + title block, and
 * SVG/PDF/DXF/HPGL/PostScript schematic plots. Pure functions; KiCad node
 * heads round-trip through parse/serialize in schematic.ts.
 */

export type {
  GraphicFill,
  GraphicOp,
  GraphicStroke,
  GraphicTextStyle,
  PageSetup,
  SchematicGraphic,
  TableCell,
  TitleBlockFields,
} from './schematic-graphics/part-01';
/** Split into declaration parts under ./schematic-graphics/ so no single file is a god-file. */
export {
  defaultPageSetup,
  drawingSheetFrame,
  GRAPHIC_HEADS,
  graphicToSexpr,
  normalizePageSetup,
  PAPER_SIZES_MM,
  pageDimensions,
  pageSetupToSexpr,
  parseGraphic,
  parsePageSetup,
} from './schematic-graphics/part-01';
export type { PlotSheetOptions } from './schematic-graphics/part-02';
export { applyGraphicOp, graphicHyperlinks, plotSchematic } from './schematic-graphics/part-02';
