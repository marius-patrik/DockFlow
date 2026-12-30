import type { PaintSlotOperator, PaintSlotOperatorOptions } from './images';
import { normalizeImages } from './normalize-images';
import { normalizePaintSlot } from './normalize-paint-slot';
import type { BlenderMaterial, BlenderPaintSlot, BlenderSceneDocument } from './scene-types';

export function applyPaintSlotOperator(
  document: BlenderSceneDocument,
  material: BlenderMaterial,
  operator: PaintSlotOperator,
  options: PaintSlotOperatorOptions = {},
): BlenderPaintSlot[] {
  normalizeImages(document);
  const slots = material.paintSlots ?? [];
  const index = Math.min(
    Math.max(0, Math.round(options.index ?? material.activePaintSlot ?? 0)),
    Math.max(0, slots.length - 1),
  );
  const ids = new Set((document.images ?? []).map((i) => i.id));
  switch (operator) {
    case 'add': {
      const slot = normalizePaintSlot(
        {
          id: options.newId ?? `paint-slot:${slots.length + 1}`,
          name: options.slot?.name ?? `Paint Slot ${slots.length + 1}`,
          channel: options.slot?.channel ?? 'baseColor',
          imageId: options.slot?.imageId ?? null,
          blendMode: options.slot?.blendMode ?? 'mix',
          opacity: options.slot?.opacity ?? 1,
          uvMap: options.slot?.uvMap ?? '',
        },
        ids,
      );
      slots.push(slot);
      material.activePaintSlot = slots.length - 1;
      break;
    }
    case 'remove':
      if (slots.length) slots.splice(index, 1);
      material.activePaintSlot = Math.min(index, Math.max(0, slots.length - 1));
      break;
    case 'duplicate': {
      const source = slots[index];
      if (!source) throw new Error('No paint slot to duplicate');
      slots.splice(index + 1, 0, {
        ...source,
        id: options.newId ?? `${source.id}.copy`,
        name: `${source.name} Copy`,
      });
      material.activePaintSlot = index + 1;
      break;
    }
    case 'moveUp':
    case 'moveDown': {
      const target = operator === 'moveUp' ? index - 1 : index + 1;
      if (target < 0 || target >= slots.length) break;
      const [moved] = slots.splice(index, 1);
      slots.splice(target, 0, moved as BlenderPaintSlot);
      material.activePaintSlot = target;
      break;
    }
    case 'setActive':
      material.activePaintSlot = index;
      break;
    case 'update': {
      const slot = slots[index];
      if (!slot) throw new Error('No paint slot to update');
      slots[index] = normalizePaintSlot({ ...slot, ...options.slot, id: slot.id }, ids);
      break;
    }
  }
  material.paintSlots = slots;
  normalizeImages(document);
  return material.paintSlots ?? [];
}
