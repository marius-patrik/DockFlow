import { cross } from './cross';
import { dot } from './dot';
import type { Vec3 } from './form-types';
import { sub } from './sub';

export function segmentIntersectsTriangle(p: Vec3, q: Vec3, tri: Vec3[]): boolean {
  const [a, b, c] = tri as [Vec3, Vec3, Vec3];
  const direction = sub(q, p);
  const edge1 = sub(b, a);
  const edge2 = sub(c, a);
  const h = cross(direction, edge2);
  const det = dot(edge1, h);
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const s = sub(p, a);
  const u = inv * dot(s, h);
  if (u < 0 || u > 1) return false;
  const r = cross(s, edge1);
  const v = inv * dot(direction, r);
  if (v < 0 || u + v > 1) return false;
  const t = inv * dot(edge2, r);
  return t > 1e-9 && t < 1 - 1e-9;
}
