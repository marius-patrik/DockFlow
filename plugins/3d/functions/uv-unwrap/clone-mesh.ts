import type { BlenderMesh } from '../scene-types';

export function cloneMesh(mesh: BlenderMesh): BlenderMesh {
  return structuredClone(mesh);
}
