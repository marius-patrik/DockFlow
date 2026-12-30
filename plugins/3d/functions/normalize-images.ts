import { MAX_IMAGES } from './images';
import { normalizeImage } from './normalize-image';
import { normalizePaintSlot } from './normalize-paint-slot';
import type { BlenderImage, BlenderSceneDocument } from './scene-types';
import { uniqueImageName } from './unique-image-name';

/** Junk-tolerant document normalisation: unique image ids/names,
 * paint slots pointing at real images, active slot in range. */
export function normalizeImages(document: BlenderSceneDocument): BlenderImage[] {
  const seen = new Set<string>();
  const images: BlenderImage[] = [];
  for (const raw of (document.images ?? []).slice(0, MAX_IMAGES)) {
    const image = normalizeImage(raw);
    if (seen.has(image.id)) continue;
    seen.add(image.id);
    image.name = uniqueImageName(images, image.name);
    images.push(image);
  }
  document.images = images;
  const ids = new Set(images.map((i) => i.id));
  for (const material of document.materials ?? []) {
    const slots = (material.paintSlots ?? []).slice(0, 64).map((s) => normalizePaintSlot(s, ids));
    const slotIds = new Set<string>();
    material.paintSlots = slots.filter((s) => {
      if (slotIds.has(s.id)) return false;
      slotIds.add(s.id);
      return true;
    });
    material.activePaintSlot = Math.min(
      Math.max(0, Math.round(material.activePaintSlot ?? 0)),
      Math.max(0, material.paintSlots.length - 1),
    );
  }
  return images;
}
