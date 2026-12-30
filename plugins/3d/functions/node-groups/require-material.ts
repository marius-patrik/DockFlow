import type { BlenderMaterial, BlenderSceneDocument } from '../scene-types';

export function requireMaterial(
  document: BlenderSceneDocument,
  materialId: string,
): BlenderMaterial {
  const material = (document.materials ?? []).find((m) => m.id === materialId);
  if (!material) throw new Error('Material not found');
  return material;
}
