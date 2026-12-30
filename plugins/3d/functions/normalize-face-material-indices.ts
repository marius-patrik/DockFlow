import type { BlenderMesh } from './scene-types';

export function normalizeFaceMaterialIndices(mesh: BlenderMesh, slotCount: number): number[] {
  const current = mesh.faceMaterialIndices ?? [];
  const indices = mesh.faces.map((_, i) =>
    slotCount === 0 ? 0 : Math.min(slotCount - 1, Math.max(0, Math.round(current[i] ?? 0))),
  );
  mesh.faceMaterialIndices = indices;
  return indices;
}
