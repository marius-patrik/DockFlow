import type { MaterialStatistics } from './materials';
import { normalizeMaterials } from './normalize-materials';
import type { BlenderSceneDocument } from './scene-types';

export function materialStatistics(document: BlenderSceneDocument): MaterialStatistics {
  const materials = normalizeMaterials(document);
  const rows = materials.map((material) => {
    let slots = 0;
    let faces = 0;
    const users = new Set<string>();
    for (const object of document.objects) {
      const objectSlots = object.materialSlots ?? [];
      objectSlots.forEach((slot, slotIndex) => {
        if (slot.materialId !== material.id) return;
        slots++;
        users.add(object.id);
        if (object.mesh) {
          for (const index of object.mesh.faceMaterialIndices ?? []) {
            if (index === slotIndex) faces++;
          }
        }
      });
    }
    return {
      id: material.id,
      name: material.name,
      users: users.size,
      slots,
      faces,
      fakeUser: material.fakeUser,
    };
  });
  return {
    materialCount: materials.length,
    slotCount: document.objects.reduce((sum, o) => sum + (o.materialSlots?.length ?? 0), 0),
    assignedFaces: rows.reduce((sum, r) => sum + r.faces, 0),
    materials: rows,
  };
}
