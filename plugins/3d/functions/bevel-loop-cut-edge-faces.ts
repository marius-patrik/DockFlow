import { edgeKey } from './bevel-loop-cut-edge-key';
import type { BlenderMesh } from './scene-types';

/** Edge key -> incident face indices. */
export function edgeFaces(mesh: BlenderMesh): Map<string, number[]> {
  const map = new Map<string, number[]>();
  mesh.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const key = edgeKey(face[i] as number, face[(i + 1) % face.length] as number);
      map.set(key, [...(map.get(key) ?? []), faceIndex]);
    }
  });
  return map;
}
