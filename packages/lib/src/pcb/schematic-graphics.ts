/**
 * Schematic graphics, page setup and plot (slice 32): text/text boxes,
 * graphic shapes, images, tables, drawing-sheet frame + title block, and
 * SVG/PDF/DXF/HPGL/PostScript schematic plots. Pure functions; KiCad node
 * heads round-trip through parse/serialize in schematic.ts.
 */

export { applyGraphicOp } from '@dockflow/lib/pcb/schematic-graphics/apply-graphic-op';
/** Split into declaration parts under ./schematic-graphics/ so no single file is a god-file. */
export { defaultPageSetup } from '@dockflow/lib/pcb/schematic-graphics/default-page-setup';
export { drawingSheetFrame } from '@dockflow/lib/pcb/schematic-graphics/drawing-sheet-frame';
export { graphicHyperlinks } from '@dockflow/lib/pcb/schematic-graphics/graphic-hyperlinks';
export { graphicToSexpr } from '@dockflow/lib/pcb/schematic-graphics/graphic-to-sexpr';
export { normalizePageSetup } from '@dockflow/lib/pcb/schematic-graphics/normalize-page-setup';
export { pageDimensions } from '@dockflow/lib/pcb/schematic-graphics/page-dimensions';
export { pageSetupToSexpr } from '@dockflow/lib/pcb/schematic-graphics/page-setup-to-sexpr';
export { parseGraphic } from '@dockflow/lib/pcb/schematic-graphics/parse-graphic';
export { parsePageSetup } from '@dockflow/lib/pcb/schematic-graphics/parse-page-setup';
export { plotSchematic } from '@dockflow/lib/pcb/schematic-graphics/plot-schematic';
export type {
  GraphicOp,
  PageSetup,
  SchematicGraphic,
  TitleBlockFields,
} from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
export {
  GRAPHIC_HEADS,
  PAPER_SIZES_MM,
  SCHEMATIC_TEXT_FONT_SIZE_MM,
} from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
