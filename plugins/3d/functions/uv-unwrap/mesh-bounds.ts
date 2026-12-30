import type { BlenderMesh, Vec3 } from '../scene-types';
import { sub3 } from './sub3';

export function meshBounds(mesh: BlenderMesh) {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const vertex of mesh.vertices)
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, vertex[axis] as number);
      max[axis] = Math.max(max[axis] as number, vertex[axis] as number);
    }
  return {
    min,
    max,
    size: sub3(max, min),
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as Vec3,
  };
}
