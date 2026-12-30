import type { BlenderGreasePencilStroke, Vec3 } from '../scene-types';

export function centroid(strokes: BlenderGreasePencilStroke[]): Vec3 {
  let count = 0;
  const sum: Vec3 = [0, 0, 0];
  for (const stroke of strokes)
    for (const entry of stroke.points) {
      count += 1;
      sum[0] += entry.position[0];
      sum[1] += entry.position[1];
      sum[2] += entry.position[2];
    }
  return count === 0 ? [0, 0, 0] : [sum[0] / count, sum[1] / count, sum[2] / count];
}
