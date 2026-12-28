/** Split into declaration parts under ./drawings/ so no single file is a god-file. */
export {
  DRAWING_SHEET_PRESETS,
  DRAWING_GDT_SYMBOLS,
  drawingSheetSize,
  drawingModelHash,
  createDefaultDrawing,
  validateDrawing,
  verifyPrintScale,
} from './drawings/part-01';
export type {
  Vec2,
  Vec3,
  DrawingPrimitive,
  DrawingBomRow,
  DrawingHoleRow,
  DrawingBendRow,
  RenderedDrawingSheet,
  GeneratedDrawing,
} from './drawings/part-01';
export { scaleLabel } from './drawings/part-03';
export { generateDrawing } from './drawings/part-05';
export { fitDeviations, generalToleranceMm, renumberBalloons } from './drawing-tables';
