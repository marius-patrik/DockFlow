import type { Vec3 } from '../scene-types';
import type { BvhNode, Triangle } from './baking-types';

export function buildBvh(triangles: Triangle[]): BvhNode | null {
  if (!triangles.length) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const t of triangles)
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, t.min[axis] as number);
      max[axis] = Math.max(max[axis] as number, t.max[axis] as number);
    }
  if (triangles.length <= 8) return { min, max, triangles };
  const extents = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const axis = extents.indexOf(Math.max(...extents));
  const sorted = [...triangles].sort(
    (p, q) => (p.centroid[axis] as number) - (q.centroid[axis] as number),
  );
  const mid = Math.floor(sorted.length / 2);
  return {
    min,
    max,
    left: buildBvh(sorted.slice(0, mid)) as BvhNode,
    right: buildBvh(sorted.slice(mid)) as BvhNode,
  };
}
