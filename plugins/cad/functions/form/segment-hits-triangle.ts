import { cross } from './cross';
import { dot } from './dot';
import type { Vec3 } from './form-types';
import { sub } from './sub';

export function segmentHitsTriangle(p: Vec3, q: Vec3, tri: [Vec3, Vec3, Vec3]): boolean {
  const [a, b, c] = tri;
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  const direction = sub(q, p);
  const h = cross(direction, e2);
  const det = dot(e1, h);
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const s = sub(p, a);
  const u = inv * dot(s, h);
  if (u < 1e-9 || u > 1 - 1e-9) return false;
  const r = cross(s, e1);
  const v = inv * dot(direction, r);
  if (v < 1e-9 || u + v > 1 - 1e-9) return false;
  const t = inv * dot(e2, r);
  return t > 1e-9 && t < 1 - 1e-9;
}
