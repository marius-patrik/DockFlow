import type { Vec3 } from '../scene-types';

export function rayBox(origin: Vec3, dir: Vec3, min: Vec3, max: Vec3, maxDist: number): boolean {
  let tMin = 0;
  let tMax = maxDist;
  for (let axis = 0; axis < 3; axis++) {
    const o = origin[axis] as number;
    const d = dir[axis] as number;
    if (Math.abs(d) < 1e-12) {
      if (o < (min[axis] as number) || o > (max[axis] as number)) return false;
      continue;
    }
    let t1 = ((min[axis] as number) - o) / d;
    let t2 = ((max[axis] as number) - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  return true;
}
