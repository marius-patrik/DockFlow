import type { CursorStyle } from './customisation';
import type { CanvasPoint, CanvasViewport, CursorGeometry } from './schematic-canvas';
import type { SchematicView } from './schematic-editor';
import { sheetToScreen } from './sheet-to-screen';

export function cursorGeometry(
  style: CursorStyle,
  sheetPoint: CanvasPoint,
  view: SchematicView,
  viewport: CanvasViewport,
): CursorGeometry {
  const at = sheetToScreen(view, sheetPoint);
  if (style === 'arrow') return { segments: [], dotRadius: 0, hideNative: false };
  if (style === 'dot') return { segments: [], dotRadius: 3, hideNative: true };
  if (style === 'full-crosshair') {
    return {
      segments: [
        { x1: 0, y1: at.y, x2: viewport.width, y2: at.y },
        { x1: at.x, y1: 0, x2: at.x, y2: viewport.height },
      ],
      dotRadius: 0,
      hideNative: true,
    };
  }
  const arm = 10;
  const gap = 3;
  return {
    segments: [
      { x1: at.x - arm, y1: at.y, x2: at.x - gap, y2: at.y },
      { x1: at.x + gap, y1: at.y, x2: at.x + arm, y2: at.y },
      { x1: at.x, y1: at.y - arm, x2: at.x, y2: at.y - gap },
      { x1: at.x, y1: at.y + gap, x2: at.x, y2: at.y + arm },
    ],
    dotRadius: 0,
    hideNative: true,
  };
}
