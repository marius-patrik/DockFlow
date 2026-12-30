import { cross } from './cross';
import { dot } from './dot';
import type { Vec3, ViewBasis } from './drawing-types';
import { normalize } from './normalize';

export function basisFromNormal(normal: Vec3, upHint: Vec3 = [0, 0, 1]): ViewBasis {
  const w = normalize(normal);
  const up = Math.abs(dot(w, normalize(upHint))) > 0.95 ? ([0, 1, 0] as Vec3) : upHint;
  const u = normalize(cross(up, w));
  const v = cross(w, u);
  return { u, v, w };
}
