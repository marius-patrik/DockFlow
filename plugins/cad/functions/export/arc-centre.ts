import type { CadSketchFeature } from '../../cad-types';

/** Circumcentre + radius of a three-point arc; null when collinear. */
export function arcCentre(
  entity: Extract<CadSketchFeature['entities'][number], { type: 'arc' }>,
): { cx: number; cy: number; r: number; startDeg: number; endDeg: number } | null {
  const { x1, y1, xm, ym, x2, y2 } = entity;
  const d = 2 * (x1 * (ym - y2) + xm * (y2 - y1) + x2 * (y1 - ym));
  if (Math.abs(d) < 1e-12) return null;
  const ux =
    ((x1 ** 2 + y1 ** 2) * (ym - y2) +
      (xm ** 2 + ym ** 2) * (y2 - y1) +
      (x2 ** 2 + y2 ** 2) * (y1 - ym)) /
    d;
  const uy =
    ((x1 ** 2 + y1 ** 2) * (x2 - xm) +
      (xm ** 2 + ym ** 2) * (x1 - x2) +
      (x2 ** 2 + y2 ** 2) * (xm - x1)) /
    d;
  const angle = (x: number, y: number) =>
    ((Math.atan2(y - uy, x - ux) * 180) / Math.PI + 360) % 360;
  // DXF arcs run counter-clockwise from start to end; when the three
  // points wind clockwise, swap the endpoints.
  const cross = (xm - x1) * (y2 - y1) - (ym - y1) * (x2 - x1);
  const startDeg = cross >= 0 ? angle(x1, y1) : angle(x2, y2);
  const endDeg = cross >= 0 ? angle(x2, y2) : angle(x1, y1);
  return { cx: ux, cy: uy, r: Math.hypot(x1 - ux, y1 - uy), startDeg, endDeg };
}
