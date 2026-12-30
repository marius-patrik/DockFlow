import type { CanvasPoint } from './schematic-canvas';
import { clampScale, type SchematicView } from './schematic-editor';

export function screenToSheet(view: SchematicView, screen: CanvasPoint): CanvasPoint {
  const scale = clampScale(view.scale);
  return { x: (screen.x - view.x) / scale, y: (screen.y - view.y) / scale };
}
