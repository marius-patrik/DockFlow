import { blendPaintColor } from './blend-paint-color';
import { imagePixels } from './image-pixels';
import type { TexturePaintStroke } from './images';
import { clamp01 } from './images-clamp01';
import { linearToSrgb } from './linear-to-srgb';
import type { BlenderImage, Vec3 } from './scene-types';
import { setImagePixels } from './set-image-pixels';

/** Paint a UV stroke into the image (materialises packed pixels).
 * Returns the number of texels touched. */
export function paintTextureStroke(image: BlenderImage, stroke: TexturePaintStroke): number {
  const pixels = imagePixels(image);
  const radius = Math.min(1, Math.max(0.001, stroke.radius));
  const strength = clamp01(stroke.strength);
  const falloff = clamp01(stroke.falloff);
  const brush: Vec3 = [
    linearToSrgb(stroke.color[0]),
    linearToSrgb(stroke.color[1]),
    linearToSrgb(stroke.color[2]),
  ];
  let touched = 0;
  for (const point of stroke.points.slice(0, 4096)) {
    const cx = point[0] * image.width;
    const cy = (1 - point[1]) * image.height;
    const rx = radius * image.width;
    const ry = radius * image.height;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(image.width - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(image.height - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const dist = Math.hypot(dx, dy);
        if (dist > 1) continue;
        const edge = falloff === 0 ? 1 : clamp01((1 - dist) / falloff);
        const factor = strength * edge * edge * (3 - 2 * edge);
        if (factor <= 0) continue;
        const o = (y * image.width + x) * 4;
        const base: Vec3 = [
          (pixels[o] as number) / 255,
          (pixels[o + 1] as number) / 255,
          (pixels[o + 2] as number) / 255,
        ];
        const mixed = blendPaintColor(base, brush, stroke.blendMode, factor);
        pixels[o] = Math.round(mixed[0] * 255);
        pixels[o + 1] = Math.round(mixed[1] * 255);
        pixels[o + 2] = Math.round(mixed[2] * 255);
        pixels[o + 3] = Math.round(
          ((pixels[o + 3] as number) / 255 + (1 - (pixels[o + 3] as number) / 255) * factor) * 255,
        );
        touched++;
      }
    }
  }
  setImagePixels(image, pixels);
  return touched;
}
