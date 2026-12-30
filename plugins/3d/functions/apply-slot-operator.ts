import type { MaterialSlotOperator } from './materials';
import { normalizeFaceMaterialIndices } from './normalize-face-material-indices';
import { normalizeMaterials } from './normalize-materials';
import { normalizeObjectSlots } from './normalize-object-slots';
import type { BlenderMaterialSlot, BlenderObject, BlenderSceneDocument } from './scene-types';

/** Slot operators; face indices remap so assignments survive
 * remove/move, exactly like Blender slot editing. */
export function applySlotOperator(
  document: BlenderSceneDocument,
  object: BlenderObject,
  operator: MaterialSlotOperator,
  options: {
    slotIndex?: number | undefined;
    materialId?: string | null | undefined;
    sourceObjectId?: string | undefined;
  } = {},
): BlenderMaterialSlot[] {
  const materials = normalizeMaterials(document);
  const slots = normalizeObjectSlots(object, materials);
  const index = options.slotIndex ?? object.activeMaterialSlot ?? 0;
  const remapFaces = (map: (old: number) => number) => {
    if (!object.mesh) return;
    const indices = normalizeFaceMaterialIndices(object.mesh, slots.length);
    object.mesh.faceMaterialIndices = indices.map(map);
  };
  switch (operator) {
    case 'add': {
      const materialId =
        options.materialId && materials.some((m) => m.id === options.materialId)
          ? options.materialId
          : null;
      slots.push({ materialId, link: 'data' });
      object.activeMaterialSlot = slots.length - 1;
      break;
    }
    case 'remove': {
      if (index < 0 || index >= slots.length) throw new Error('Material slot does not exist');
      slots.splice(index, 1);
      remapFaces((old) => (old === index ? 0 : old > index ? old - 1 : old));
      object.activeMaterialSlot = Math.min(index, Math.max(0, slots.length - 1));
      break;
    }
    case 'setActive': {
      if (index < 0 || index >= slots.length) throw new Error('Material slot does not exist');
      object.activeMaterialSlot = index;
      break;
    }
    case 'assignMaterial': {
      if (index < 0 || index >= slots.length) throw new Error('Material slot does not exist');
      const materialId = options.materialId ?? null;
      if (materialId !== null && !materials.some((m) => m.id === materialId)) {
        throw new Error('Material does not exist');
      }
      (slots[index] as BlenderMaterialSlot).materialId = materialId;
      object.activeMaterialSlot = index;
      break;
    }
    case 'moveUp':
    case 'moveDown': {
      const target = operator === 'moveUp' ? index - 1 : index + 1;
      if (index < 0 || index >= slots.length || target < 0 || target >= slots.length) break;
      const [moved] = slots.splice(index, 1);
      slots.splice(target, 0, moved as BlenderMaterialSlot);
      remapFaces((old) => (old === index ? target : old === target ? index : old));
      object.activeMaterialSlot = target;
      break;
    }
    case 'copyFromObject':
    case 'linkFromObject': {
      const source = document.objects.find((o) => o.id === options.sourceObjectId);
      if (!source) throw new Error('Source object does not exist');
      const sourceSlots = normalizeObjectSlots(source, materials);
      object.materialSlots = sourceSlots.map((slot) => ({
        materialId: slot.materialId,
        link: operator === 'linkFromObject' ? 'object' : slot.link,
      }));
      object.activeMaterialSlot = Math.min(
        source.activeMaterialSlot ?? 0,
        Math.max(0, object.materialSlots.length - 1),
      );
      if (object.mesh) {
        normalizeFaceMaterialIndices(object.mesh, object.materialSlots.length);
      }
      return object.materialSlots;
    }
  }
  object.materialSlots = slots;
  if (object.mesh) normalizeFaceMaterialIndices(object.mesh, slots.length);
  return slots;
}
