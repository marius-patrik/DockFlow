import type { CadRecomputeResult } from '../../cad-types';
import { cross } from './cross';
import type { Triangle, Vec3 } from './drawing-types';
import { length3 } from './length3';
import { normalize } from './normalize';
import { sub } from './sub';

export function meshTriangles(result: CadRecomputeResult): Triangle[] {
  const { positions, indices } = result.mesh;
  const triangles: Triangle[] = [];
  const vertex = (index: number): Vec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const points: [Vec3, Vec3, Vec3] = [
      vertex(indices[i] ?? 0),
      vertex(indices[i + 1] ?? 0),
      vertex(indices[i + 2] ?? 0),
    ];
    const normal = cross(sub(points[1], points[0]), sub(points[2], points[0]));
    if (length3(normal) < 1e-12) continue;
    triangles.push({ points, normal: normalize(normal) });
  }
  if (triangles.length > 0) return triangles;
  // Empty mesh: draw the bounding box so the sheet is never blank.
  const { min, max } = result.mass.bbox;
  const corners: Vec3[] = [
    [min[0], min[1], min[2]],
    [max[0], min[1], min[2]],
    [max[0], max[1], min[2]],
    [min[0], max[1], min[2]],
    [min[0], min[1], max[2]],
    [max[0], min[1], max[2]],
    [max[0], max[1], max[2]],
    [min[0], max[1], max[2]],
  ];
  const faces: Array<[number, number, number, number]> = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  for (const [a, b, c, d] of faces) {
    for (const tri of [
      [a, b, c],
      [a, c, d],
    ]) {
      const points = tri.map((i) => corners[i]) as [Vec3, Vec3, Vec3];
      triangles.push({
        points,
        normal: normalize(cross(sub(points[1], points[0]), sub(points[2], points[0]))),
      });
    }
  }
  return triangles;
}
