import { normalizeFaceMaterialIndices } from './normalize-face-material-indices';
import type { BlenderMaterial, BlenderMaterialSlot, BlenderObject } from './scene-types';

export function normalizeObjectSlots(
  object: BlenderObject,
  materials: BlenderMaterial[],
): BlenderMaterialSlot[] {
  const ids = new Set(materials.map((m) => m.id));
  const slots = (object.materialSlots ?? []).slice(0, 256).map((slot) => ({
    materialId: slot?.materialId && ids.has(slot.materialId) ? slot.materialId : null,
    link: slot?.link === 'object' ? ('object' as const) : ('data' as const),
  }));
  object.materialSlots = slots;
  object.activeMaterialSlot = Math.min(
    Math.max(0, Math.round(object.activeMaterialSlot ?? 0)),
    Math.max(0, slots.length - 1),
  );
  if (object.mesh) normalizeFaceMaterialIndices(object.mesh, slots.length);
  return slots;
}
