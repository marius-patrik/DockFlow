/** Split into declaration parts under ./drawings/ so no single file is a god-file. */

export { fitDeviations, generalToleranceMm, renumberBalloons } from './drawing-tables';
export type {
  DrawingBendRow,
  DrawingBomRow,
  DrawingHoleRow,
  DrawingPrimitive,
  GeneratedDrawing,
  RenderedDrawingSheet,
  Vec2,
  Vec3,
} from './drawings/part-01';
export {
  createDefaultDrawing,
  DRAWING_GDT_SYMBOLS,
  DRAWING_SHEET_PRESETS,
  drawingModelHash,
  drawingSheetSize,
  validateDrawing,
  verifyPrintScale,
} from './drawings/part-01';
export { scaleLabel } from './drawings/part-03';
export { generateDrawing } from './drawings/part-05';
