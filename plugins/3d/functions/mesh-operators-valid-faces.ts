import type { BlenderMesh } from './scene-types';

export function validFaces(mesh: BlenderMesh, indices: number[]): number[] {
  return [...new Set(indices)].filter((i) => i >= 0 && i < mesh.faces.length);
}
