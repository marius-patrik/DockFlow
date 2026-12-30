import { normalizeFaceMaterialIndices } from './normalize-face-material-indices';
import type { BlenderObject } from './scene-types';

/** Faces of an object using a slot (Select by Material). */
export function selectFacesBySlot(object: BlenderObject, slotIndex: number): number[] {
  if (!object.mesh) return [];
  const indices = normalizeFaceMaterialIndices(object.mesh, object.materialSlots?.length ?? 0);
  return indices.flatMap((index, face) => (index === slotIndex ? [face] : []));
}
