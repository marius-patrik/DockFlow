import type { Vec3 } from '../scene-types';
import type { Triangle } from './baking-types';
import { cross } from './cross';
import { dot } from './dot';
import { sub } from './sub';

export function rayTriangle(origin: Vec3, dir: Vec3, t: Triangle, maxDist: number): boolean {
  const e1 = sub(t.b, t.a);
  const e2 = sub(t.c, t.a);
  const p = cross(dir, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const s = sub(origin, t.a);
  const u = dot(s, p) * inv;
  if (u < -1e-9 || u > 1 + 1e-9) return false;
  const q = cross(s, e1);
  const v = dot(dir, q) * inv;
  if (v < -1e-9 || u + v > 1 + 1e-9) return false;
  const dist = dot(e2, q) * inv;
  return dist > 1e-4 && dist < maxDist;
}
