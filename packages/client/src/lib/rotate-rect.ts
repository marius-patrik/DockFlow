import type { PdfRect } from '@dockflow/plugin-document/functions/pdf';

/**
 * Re-project a page-fraction rect captured at one view rotation to another.
 * Rotations are clockwise degrees in screen space (y down), so a +90 step
 * maps point (x, y) -> (1 - y, x).
 */
export function rotateRect(rect: PdfRect, fromRotation: number, toRotation: number): PdfRect {
  const steps = (((toRotation - fromRotation) % 360) + 360) % 360;
  if (steps === 0) return rect;
  const rotatePoint = (x: number, y: number): [number, number] => {
    switch (steps) {
      case 90:
        return [1 - y, x];
      case 180:
        return [1 - x, 1 - y];
      case 270:
        return [y, 1 - x];
      default:
        return [x, y];
    }
  };
  const [x1, y1] = rotatePoint(rect.x, rect.y);
  const [x2, y2] = rotatePoint(rect.x + rect.w, rect.y + rect.h);
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}
