import type { BlenderMesh } from '../scene-types';

export function vertexGroupWeights(mesh: BlenderMesh, name: string | undefined): number[] | null {
  if (!name) return null;
  const group = mesh.paint?.vertexGroups.find((candidate) => candidate.name === name);
  return group ? group.weights : null;
}
