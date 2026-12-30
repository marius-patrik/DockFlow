import { blendPaintColor } from './blend-paint-color';
import { findImage } from './find-image';
import { sampleImage } from './sample-image';
import type {
  BlenderMaterial,
  BlenderPaintChannel,
  BlenderSceneDocument,
  Vec2,
  Vec3,
} from './scene-types';

/** Composite the paint-slot stack for one channel at a UV point
 * over a base colour (linear). */
export function samplePaintChannel(
  document: BlenderSceneDocument,
  material: BlenderMaterial,
  channel: BlenderPaintChannel,
  uv: Vec2,
  base: Vec3,
): Vec3 {
  let result = base;
  for (const slot of material.paintSlots ?? []) {
    if (slot.channel !== channel || !slot.imageId) continue;
    const image = findImage(document, slot.imageId);
    if (!image) continue;
    const sampled = sampleImage(image, uv);
    result = blendPaintColor(result, sampled.color, slot.blendMode, slot.opacity * sampled.alpha);
  }
  return result;
}
