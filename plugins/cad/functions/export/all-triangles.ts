import type { CadExportBody, CadExportUnit, Vec3 } from './part-01';
import { transformedPositions } from './transformed-positions';
import { triangleNormal } from './triangle-normal';
import { vertexAt } from './vertex-at';

export function allTriangles(bodies: CadExportBody[], unit: CadExportUnit) {
  const triangles: Array<{ normal: Vec3; vertices: [Vec3, Vec3, Vec3] }> = [];
  for (const body of bodies) {
    const positions = transformedPositions(body, unit);
    for (let i = 0; i < body.indices.length; i += 3) {
      const vertices: [Vec3, Vec3, Vec3] = [
        vertexAt(positions, body.indices[i] ?? 0),
        vertexAt(positions, body.indices[i + 1] ?? 0),
        vertexAt(positions, body.indices[i + 2] ?? 0),
      ];
      triangles.push({ normal: triangleNormal(...vertices), vertices });
    }
  }
  return triangles;
}
