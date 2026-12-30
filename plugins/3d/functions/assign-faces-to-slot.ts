import { normalizeFaceMaterialIndices } from './normalize-face-material-indices';
import type { BlenderObject } from './scene-types';

export function assignFacesToSlot(
  object: BlenderObject,
  slotIndex: number,
  faces?: number[],
): number {
  if (!object.mesh) throw new Error('Object has no editable mesh (convert it first)');
  const slotCount = object.materialSlots?.length ?? 0;
  if (slotIndex < 0 || slotIndex >= slotCount) throw new Error('Material slot does not exist');
  const indices = normalizeFaceMaterialIndices(object.mesh, slotCount);
  const targets = faces?.length ? faces : indices.map((_, i) => i);
  let assigned = 0;
  for (const face of targets) {
    if (face >= 0 && face < indices.length) {
      indices[face] = slotIndex;
      assigned++;
    }
  }
  object.mesh.faceMaterialIndices = indices;
  object.activeMaterialSlot = slotIndex;
  return assigned;
}
