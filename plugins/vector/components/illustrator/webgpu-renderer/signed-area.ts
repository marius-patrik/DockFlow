import type { Vec } from '../../../functions/illustrator/model';
import { vecAt } from './part-01-vec-at';

export function signedArea(pts: Vec[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = vecAt(pts, i);
    const b = vecAt(pts, (i + 1) % pts.length);
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}
