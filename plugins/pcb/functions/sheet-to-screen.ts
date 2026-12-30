import type { CanvasPoint } from './schematic-canvas';
import { clampScale, type SchematicView } from './schematic-editor';

export function sheetToScreen(view: SchematicView, sheet: CanvasPoint): CanvasPoint {
  const scale = clampScale(view.scale);
  return { x: view.x + sheet.x * scale, y: view.y + sheet.y * scale };
}
