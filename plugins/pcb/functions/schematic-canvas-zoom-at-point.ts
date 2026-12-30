import type { CanvasPoint } from './schematic-canvas';
import { clampScale, type SchematicView } from './schematic-editor';
import { screenToSheet } from './screen-to-sheet';

/**
 * Zoom keeping the sheet point under `anchorPx` (cursor / pinch
 * midpoint, canvas-relative px) exactly under the anchor.
 */
export function zoomAtPoint(
  view: SchematicView,
  anchorPx: CanvasPoint,
  factor: number,
): SchematicView {
  const scale = clampScale(view.scale * (Number.isFinite(factor) && factor > 0 ? factor : 1));
  const sheet = screenToSheet(view, anchorPx);
  return { scale, x: anchorPx.x - sheet.x * scale, y: anchorPx.y - sheet.y * scale };
}
