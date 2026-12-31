import { imagePixels } from './image-pixels';
import type { ImageSampleOptions } from './images';
import { clamp01 } from './images-clamp01';
import type { BlenderImage, BlenderImageExtension, Vec2, Vec3 } from './scene-types';
import { srgbToLinear } from './srgb-to-linear';

function wrapCoordinate(t: number, extension: BlenderImageExtension): number | null {
  if (extension === 'clip') return t < 0 || t > 1 ? null : t;
  if (extension === 'extend') return clamp01(t);
  if (extension === 'mirror') {
    const m = ((t % 2) + 2) % 2;
    return m > 1 ? 2 - m : m;
  }
  return ((t % 1) + 1) % 1;
}

/** Sample at UV (v=0 bottom, Blender convention) returning linear
 * RGB + alpha. Colour space conversion: sRGB/ACEScg decode to
 * linear, linear/nonColor pass through. */
export function sampleImage(
  image: BlenderImage,
  uv: Vec2,
  options: ImageSampleOptions = {},
): { color: Vec3; alpha: number } {
  const extension = options.extension ?? image.extension;
  const interpolation = options.interpolation ?? image.interpolation;
  const colorSpace = options.colorSpace ?? image.colorSpace;
  const u = wrapCoordinate(uv[0], extension);
  const v = wrapCoordinate(uv[1], extension);
  if (u === null || v === null) return { color: [0, 0, 0], alpha: 0 };
  const pixels = imagePixels(image);
  const texel = (x: number, y: number): [number, number, number, number] => {
    const cx = Math.min(image.width - 1, Math.max(0, x));
    const cy = Math.min(image.height - 1, Math.max(0, y));
    const o = (cy * image.width + cx) * 4;
    return [
      (pixels[o] as number) / 255,
      (pixels[o + 1] as number) / 255,
      (pixels[o + 2] as number) / 255,
      (pixels[o + 3] as number) / 255,
    ];
  };
  // Pixel-centre coordinates; v flips because row 0 is the top.
  const px = u * image.width - 0.5;
  const py = (1 - v) * image.height - 0.5;
  let rgba: [number, number, number, number];
  if (interpolation === 'closest') {
    rgba = texel(Math.round(px), Math.round(py));
  } else {
    // linear / cubic / smart share bilinear at this resolution;
    // cubic sharpens the weights (Catmull-Rom-ish smoothstep).
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    let fx = px - x0;
    let fy = py - y0;
    if (interpolation === 'cubic' || interpolation === 'smart') {
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
    }
    const c00 = texel(x0, y0);
    const c10 = texel(x0 + 1, y0);
    const c01 = texel(x0, y0 + 1);
    const c11 = texel(x0 + 1, y0 + 1);
    rgba = [0, 1, 2, 3].map((i) => {
      const top = (c00[i] as number) * (1 - fx) + (c10[i] as number) * fx;
      const bottom = (c01[i] as number) * (1 - fx) + (c11[i] as number) * fx;
      return top * (1 - fy) + bottom * fy;
    }) as [number, number, number, number];
  }
  let [r, g, b, a] = rgba;
  if (image.alphaMode === 'none') a = 1;
  if (image.alphaMode === 'premultiplied' && a > 0) {
    r = clamp01(r / a);
    g = clamp01(g / a);
    b = clamp01(b / a);
  }
  const decode = colorSpace === 'sRGB' || colorSpace === 'acescg';
  return {
    color: decode ? [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)] : [r, g, b],
    alpha: a,
  };
}
