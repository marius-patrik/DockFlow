import { finite } from './schematic-canvas-finite';
import type { SchematicView } from './schematic-editor';

export function panView(view: SchematicView, dxPx: number, dyPx: number): SchematicView {
  return { ...view, x: view.x + finite(dxPx), y: view.y + finite(dyPx) };
}
