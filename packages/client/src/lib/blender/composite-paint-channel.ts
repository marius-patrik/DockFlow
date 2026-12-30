import { MAX_IMAGE_SIZE } from './images';
import { linearToSrgb } from './linear-to-srgb';
import { samplePaintChannel } from './sample-paint-channel';
import type {
  BlenderMaterial,
  BlenderPaintChannel,
  BlenderSceneDocument,
  Vec2,
  Vec3,
} from './scene-types';

/** Composite one channel to an RGBA byte grid (viewport/glTF
 * texture), or null when the material has no slot for it. */
export function compositePaintChannel(
  document: BlenderSceneDocument,
  material: BlenderMaterial,
  channel: BlenderPaintChannel,
  base: Vec3,
  size = 256,
): { width: number; height: number; pixels: Uint8Array } | null {
  const slots = (material.paintSlots ?? []).filter((s) => s.channel === channel && s.imageId);
  if (!slots.length) return null;
  const width = Math.min(MAX_IMAGE_SIZE, Math.max(1, Math.round(size)));
  const height = width;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const uv: Vec2 = [(x + 0.5) / width, 1 - (y + 0.5) / height];
      const color = samplePaintChannel(document, material, channel, uv, base);
      const o = (y * width + x) * 4;
      pixels[o] = Math.round(linearToSrgb(color[0]) * 255);
      pixels[o + 1] = Math.round(linearToSrgb(color[1]) * 255);
      pixels[o + 2] = Math.round(linearToSrgb(color[2]) * 255);
      pixels[o + 3] = 255;
    }
  }
  return { width, height, pixels };
}
