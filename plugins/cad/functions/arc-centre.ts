import type { CadSketchEntity } from '../cad-types';
import type { SketchPoint } from './sketch-dimensions';

export function arcCentre(entity: Extract<CadSketchEntity, { type: 'arc' }>): SketchPoint {
  const { x1, y1, xm, ym, x2, y2 } = entity;
  const d = 2 * (x1 * (ym - y2) + xm * (y2 - y1) + x2 * (y1 - ym));
  if (Math.abs(d) < 1e-12) return [xm, ym];
  const s1 = x1 ** 2 + y1 ** 2;
  const sm = xm ** 2 + ym ** 2;
  const s2 = x2 ** 2 + y2 ** 2;
  return [
    (s1 * (ym - y2) + sm * (y2 - y1) + s2 * (y1 - ym)) / d,
    (s1 * (x2 - xm) + sm * (x1 - x2) + s2 * (xm - x1)) / d,
  ];
}
