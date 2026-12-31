import type { BlenderMesh } from '../scene-types';
import { edgeKey } from './edge-key';
import type { FaceNeighbour } from './uv-unwrap-types';

export function faceNeighbours(mesh: BlenderMesh): FaceNeighbour[][] {
  const byEdge = new Map<string, Array<{ face: number; a: number; b: number }>>();
  mesh.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = edgeKey(a, b);
      const list = byEdge.get(key) ?? [];
      list.push({ face: faceIndex, a, b });
      byEdge.set(key, list);
    }
  });
  const neighbours: FaceNeighbour[][] = mesh.faces.map(() => []);
  for (const list of byEdge.values()) {
    for (const entry of list) {
      for (const other of list) {
        if (other.face !== entry.face)
          neighbours[entry.face]?.push({ face: other.face, a: entry.a, b: entry.b });
      }
    }
  }
  return neighbours;
}
