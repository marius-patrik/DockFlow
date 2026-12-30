import { add } from './add';
import { cross } from './cross';
import type { SketchPoint } from './part-01';
import { scalePt } from './scale-pt';
import { sub } from './sub';

export function segmentIntersection(
  a: SketchPoint,
  b: SketchPoint,
  c: SketchPoint,
  d: SketchPoint,
): SketchPoint | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const denom = cross(r, s);
  if (Math.abs(denom) < 1e-12) return null;
  const t = cross(sub(c, a), s) / denom;
  const u = cross(sub(c, a), r) / denom;
  if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) return null;
  return add(a, scalePt(r, t));
}
