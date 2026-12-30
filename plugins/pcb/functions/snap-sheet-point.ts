import type { CanvasPoint } from './schematic-canvas';
import { finite } from './schematic-canvas-finite';

/**
 * Grid snap for placement, wire endpoints and dragging. Holding Alt
 * (the KiCad snap-override modifier) returns the raw point.
 */
export function snapSheetPoint(
  point: CanvasPoint,
  spacingMm: number,
  enabled: boolean,
  override = false,
): CanvasPoint {
  if (!enabled || override || !(spacingMm > 0)) return { x: finite(point.x), y: finite(point.y) };
  return {
    x: Math.round(point.x / spacingMm) * spacingMm,
    y: Math.round(point.y / spacingMm) * spacingMm,
  };
}
