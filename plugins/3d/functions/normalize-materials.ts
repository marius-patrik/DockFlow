import { normalizeNodeGroups } from './node-groups';
import { normalizeImages } from './normalize-images';
import { normalizeMaterial } from './normalize-material';
import { normalizeObjectSlots } from './normalize-object-slots';
import type { BlenderMaterial, BlenderSceneDocument } from './scene-types';

/** Junk-tolerant document normalisation: unique ids/names, slots
 * pointing at real materials, face indices aligned + in range. */
export function normalizeMaterials(document: BlenderSceneDocument): BlenderMaterial[] {
  const seen = new Set<string>();
  const materials: BlenderMaterial[] = [];
  for (const raw of document.materials ?? []) {
    const material = normalizeMaterial(raw);
    if (seen.has(material.id)) continue;
    seen.add(material.id);
    materials.push(material);
  }
  document.materials = materials;
  normalizeImages(document);
  normalizeNodeGroups(document);
  for (const object of document.objects) normalizeObjectSlots(object, materials);
  return materials;
}
