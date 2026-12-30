import { triangleNormal } from './triangle-normal';
import { vertexAt } from './vertex-at';

export function vertexNormals(positions: number[], indices: number[]): number[] {
  const normals = new Array<number>(positions.length).fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0];
    const normal = triangleNormal(
      vertexAt(positions, a),
      vertexAt(positions, b),
      vertexAt(positions, c),
    );
    for (const index of [a, b, c]) {
      normals[index * 3] = (normals[index * 3] ?? 0) + normal[0];
      normals[index * 3 + 1] = (normals[index * 3 + 1] ?? 0) + normal[1];
      normals[index * 3 + 2] = (normals[index * 3 + 2] ?? 0) + normal[2];
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i] ?? 0, normals[i + 1] ?? 0, normals[i + 2] ?? 0) || 1;
    normals[i] = (normals[i] ?? 0) / length;
    normals[i + 1] = (normals[i + 1] ?? 0) / length;
    normals[i + 2] = (normals[i + 2] ?? 0) / length;
  }
  return normals;
}
