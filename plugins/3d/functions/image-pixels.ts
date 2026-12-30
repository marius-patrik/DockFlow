import { pixelCache } from './images';
import { base64ToBytes } from './images-base64-to-bytes';
import { linearToSrgb } from './linear-to-srgb';
import type { BlenderImage, Vec3 } from './scene-types';

/** Deterministic generated pixel (sRGB bytes) at x/y. UV grid is
 * Blender's checker + cross; colour grid is the hue/sat ramp. */
function generatedPixel(
  image: BlenderImage,
  x: number,
  y: number,
): [number, number, number, number] {
  const u = (x + 0.5) / image.width;
  const v = 1 - (y + 0.5) / image.height;
  if (image.generatedType === 'uvGrid') {
    const cell = 8;
    const cx = Math.floor(u * cell);
    const cy = Math.floor(v * cell);
    const checker = (cx + cy) % 2 === 0;
    const cross =
      Math.abs(u * cell - Math.round(u * cell)) < 0.04 ||
      Math.abs(v * cell - Math.round(v * cell)) < 0.04;
    const base: Vec3 = checker ? [0.75, 0.75, 0.75] : [0.25, 0.25, 0.25];
    const rgb: Vec3 = cross ? [1, 0.2, 0.2] : base;
    return [rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, 255];
  }
  if (image.generatedType === 'colorGrid') {
    const hue = u * 6;
    const seg = Math.floor(hue) % 6;
    const f = hue - Math.floor(hue);
    const table: Vec3[] = [
      [1, f, 0],
      [1 - f, 1, 0],
      [0, 1, f],
      [0, 1 - f, 1],
      [f, 0, 1],
      [1, 0, 1 - f],
    ];
    const rgb = table[seg] as Vec3;
    const sat = 0.25 + 0.75 * v;
    return [
      (1 - (1 - rgb[0]) * sat) * 255,
      (1 - (1 - rgb[1]) * sat) * 255,
      (1 - (1 - rgb[2]) * sat) * 255,
      255,
    ];
  }
  const [r, g, b, a] = image.generatedColor;
  return [linearToSrgb(r) * 255, linearToSrgb(g) * 255, linearToSrgb(b) * 255, a * 255];
}

/** RGBA bytes for the image: packed pixels, else generated.
 * Cached per data-block (sampling/compositing is per-texel). */
export function imagePixels(image: BlenderImage): Uint8Array {
  const key =
    image.pixelsBase64 ??
    `${image.generatedType}:${image.width}x${image.height}:${image.generatedColor.join(',')}`;
  const cached = pixelCache.get(image);
  if (cached && cached.key === key) return cached.bytes;
  if (image.pixelsBase64) {
    const bytes = base64ToBytes(image.pixelsBase64);
    if (bytes && bytes.length === image.width * image.height * 4) {
      pixelCache.set(image, { key, bytes });
      return bytes;
    }
  }
  const bytes = new Uint8Array(image.width * image.height * 4);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const px = generatedPixel(image, x, y);
      const o = (y * image.width + x) * 4;
      bytes[o] = px[0];
      bytes[o + 1] = px[1];
      bytes[o + 2] = px[2];
      bytes[o + 3] = px[3];
    }
  }
  pixelCache.set(image, { key, bytes });
  return bytes;
}
