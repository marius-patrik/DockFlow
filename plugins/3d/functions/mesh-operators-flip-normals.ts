import { cloneMesh } from './mesh-operators-clone-mesh';
import { validFaces } from './mesh-operators-valid-faces';
import type { BlenderMesh } from './scene-types';

export function flipNormals(mesh: BlenderMesh, faceIndices?: number[]): BlenderMesh {
  const selected = new Set(
    faceIndices ? validFaces(mesh, faceIndices) : mesh.faces.map((_, i) => i),
  );
  const next = cloneMesh(mesh);
  next.faces = mesh.faces.map((face, i) => (selected.has(i) ? [...face].reverse() : [...face]));
  return next;
}
