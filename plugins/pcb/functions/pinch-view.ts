import { panView } from './pan-view';
import type { CanvasPoint } from './schematic-canvas';
import { zoomAtPoint } from './schematic-canvas-zoom-at-point';
import type { SchematicView } from './schematic-editor';

/**
 * Two-finger gesture in one transform: zoom by the finger-distance
 * ratio anchored at the new midpoint, plus pan by the midpoint travel.
 */
export function pinchView(
  view: SchematicView,
  previousMidPx: CanvasPoint,
  nextMidPx: CanvasPoint,
  distanceRatio: number,
): SchematicView {
  const panned = panView(view, nextMidPx.x - previousMidPx.x, nextMidPx.y - previousMidPx.y);
  return zoomAtPoint(panned, nextMidPx, distanceRatio);
}
