import { defaultMaterial } from '../default-material';
import { hexToLinear } from '../hex-to-linear';
import type {
  BlenderMaterial,
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
} from '../scene-types';

export function materialForFace(
  document: BlenderSceneDocument,
  object: BlenderObject,
  mesh: BlenderMesh,
  faceIndex: number,
): BlenderMaterial {
  const slots = object.materialSlots ?? [];
  const slotIndex = mesh.faceMaterialIndices?.[faceIndex] ?? object.activeMaterialSlot ?? 0;
  const materialId = slots[slotIndex]?.materialId ?? slots.find((s) => s.materialId)?.materialId;
  return (
    (document.materials ?? []).find((m) => m.id === materialId) ??
    defaultMaterial('bake-default', 'Bake Default', {
      principled: { baseColor: hexToLinear(object.color) } as BlenderMaterial['principled'],
    })
  );
}
