import { add } from './add';
import { dot } from './dot';
import type { Vec3 } from './drawing-types';
import { scale3 } from './scale3';
import { sub } from './sub';

export function clipPolygonToPlane(
  points: Vec3[],
  normal: Vec3,
  offset: number,
  keepBelow: boolean,
): Vec3[] {
  const out: Vec3[] = [];
  const distance = (p: Vec3) => dot(p, normal) - offset;
  for (let i = 0; i < points.length; i++) {
    const current = points[i]!;
    const next = points[(i + 1) % points.length]!;
    const dc = distance(current);
    const dn = distance(next);
    const inside = (d: number) => (keepBelow ? d <= 1e-9 : d >= -1e-9);
    if (inside(dc)) out.push(current);
    if (inside(dc) !== inside(dn)) {
      const t = dc / (dc - dn);
      out.push(add(current, scale3(sub(next, current), t)));
    }
  }
  return out;
}
