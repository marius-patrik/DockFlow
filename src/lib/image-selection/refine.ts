/**
 * Image slice 30 (§45): Select and Mask engine — refine edge,
 * decontaminate colours, colour range, focus area, marching ants.
 * Pure functions over alpha masks + RGBA buffers.
 */
import {
  clamp01,
  expandContractMask,
  featherMask,
  type Mask,
  makeMask,
} from './mask-maths';

export interface RefineOptions {
  radius: number;
  smartRadius?: boolean;
  contrast?: number;
  shiftEdge?: number;
  feather?: number;
}

/**
 * Refine edge: blur only the edge band (partial alpha or near it),
 * optionally weight the radius by local edge strength (smart
 * radius), steepen with contrast, then shift the edge in/out.
 */
export function refineEdge(mask: Mask, options: RefineOptions): Mask {
  const radius = Math.max(0, Math.min(250, options.radius || 0));
  let current = mask;
  if (radius > 0) {
    const blurred = featherMask(mask, radius);
    const data = new Float32Array(mask.data.length);
    for (let i = 0; i < data.length; i++) {
      const value = clamp01(mask.data[i]!);
      const band = 1 - Math.abs(value - 0.5) * 2;
      const weight = options.smartRadius ? band * band : band;
      data[i] = clamp01(value * (1 - weight) + blurred.data[i]! * weight);
    }
    current = { width: mask.width, height: mask.height, data };
  }
  const contrast = Math.max(0, Math.min(1, options.contrast ?? 0));
  if (contrast > 0) {
    const data = new Float32Array(current.data.length);
    for (let i = 0; i < data.length; i++) {
      const value = clamp01(current.data[i]!);
      data[i] = clamp01(0.5 + (value - 0.5) * (1 + contrast * 3));
    }
    current = { width: mask.width, height: mask.height, data };
  }
  const shift = Math.round(Math.max(-100, Math.min(100, options.shiftEdge ?? 0)));
  if (shift !== 0) current = expandContractMask(current, shift);
  if ((options.feather ?? 0) > 0) current = featherMask(current, options.feather!);
  return current;
}

/**
 * Decontaminate colours: for semi-transparent pixels, solve
 * observed = fg*alpha + bg*(1-alpha) for fg. Alpha is unchanged;
 * fully opaque/transparent pixels pass through.
 */
export function decontaminateColours(
  rgba: Uint8Array,
  mask: Mask,
  background: { r: number; g: number; b: number },
): Uint8Array {
  const out = new Uint8Array(rgba);
  const bg = [background.r, background.g, background.b];
  for (let i = 0; i < mask.data.length; i++) {
    const alpha = clamp01(mask.data[i]!);
    if (alpha <= 0.001 || alpha >= 0.999) continue;
    for (let channel = 0; channel < 3; channel++) {
      const observed = out[i * 4 + channel]!;
      const fg = (observed - bg[channel]! * (1 - alpha)) / alpha;
      out[i * 4 + channel] = Math.max(0, Math.min(255, Math.round(fg)));
    }
  }
  return out;
}

export interface ColourSample {
  r: number;
  g: number;
  b: number;
  x?: number;
  y?: number;
}

export interface ColourRangeOptions {
  fuzziness: number;
  localized?: boolean;
  clusterRadius?: number;
}

const colourDistance = (rgba: Uint8Array, i: number, sample: ColourSample) =>
  Math.hypot(rgba[i * 4]! - sample.r, rgba[i * 4 + 1]! - sample.g, rgba[i * 4 + 2]! - sample.b) /
  (255 * Math.sqrt(3));

/** Colour Range: fuzziness falloff from sampled colours. */
export function colourRangeMask(
  rgba: Uint8Array,
  width: number,
  height: number,
  samples: ColourSample[],
  options: ColourRangeOptions,
): Mask {
  const mask = makeMask(width, height);
  const fuzziness = Math.max(0.001, Math.min(1, options.fuzziness / 200 || 0.001));
  const clusterRadius = Math.max(1, options.clusterRadius ?? Math.max(width, height) / 2);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let best = 0;
      for (const sample of samples) {
        let score = clamp01(1 - colourDistance(rgba, i, sample) / fuzziness);
        if (options.localized && sample.x !== undefined && sample.y !== undefined) {
          const distance = Math.hypot(x - sample.x, y - sample.y) / clusterRadius;
          score *= clamp01(1 - distance);
        }
        best = Math.max(best, score);
      }
      mask.data[i] = best;
    }
  return mask;
}

/** Skin-tone preset samples for Colour Range (stated approximation). */
export const SKIN_TONE_SAMPLES: ColourSample[] = [
  { r: 255, g: 219, b: 172 },
  { r: 241, g: 194, b: 125 },
  { r: 224, g: 172, b: 105 },
  { r: 198, g: 134, b: 66 },
  { r: 141, g: 85, b: 36 },
  { r: 85, g: 51, b: 28 },
];

export interface FocusAreaOptions {
  threshold: number;
  falloff?: number;
}

/** Focus Area: local gradient energy → in-focus mask. */
export function focusAreaMask(
  rgba: Uint8Array,
  width: number,
  height: number,
  options: FocusAreaOptions,
): Mask {
  const luma = new Float32Array(width * height);
  for (let i = 0; i < luma.length; i++)
    luma[i] = (rgba[i * 4]! * 0.2126 + rgba[i * 4 + 1]! * 0.7152 + rgba[i * 4 + 2]! * 0.0722) / 255;
  const energy = makeMask(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const right = luma[y * width + Math.min(width - 1, x + 1)]!;
      const down = luma[Math.min(height - 1, y + 1) * width + x]!;
      energy.data[i] = Math.min(1, Math.hypot(right - luma[i]!, down - luma[i]!) * 4);
    }
  const spread = featherMask(energy, 3);
  const threshold = clamp01(options.threshold);
  const falloff = Math.max(0.001, options.falloff ?? 0.15);
  const mask = makeMask(width, height);
  for (let i = 0; i < mask.data.length; i++)
    mask.data[i] = clamp01((spread.data[i]! - threshold) / falloff + 0.5);
  return mask;
}

export interface ContourSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  phase: number;
}

/** Marching-ants contour: marching squares at the 50% level. */
export function marchingAntsContour(mask: Mask, level = 0.5): ContourSegment[] {
  const segments: ContourSegment[] = [];
  let phase = 0;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= mask.width || y >= mask.height
      ? 0
      : clamp01(mask.data[y * mask.width + x]!);
  const lerp = (a: number, b: number) => (b === a ? 0.5 : (level - a) / (b - a));
  for (let y = -1; y < mask.height; y++)
    for (let x = -1; x < mask.width; x++) {
      const tl = at(x, y);
      const tr = at(x + 1, y);
      const br = at(x + 1, y + 1);
      const bl = at(x, y + 1);
      const points: { x: number; y: number }[] = [];
      if (tl < level !== tr < level) points.push({ x: x + lerp(tl, tr), y });
      if (tr < level !== br < level) points.push({ x: x + 1, y: y + lerp(tr, br) });
      if (bl < level !== br < level) points.push({ x: x + lerp(bl, br), y: y + 1 });
      if (tl < level !== bl < level) points.push({ x, y: y + lerp(tl, bl) });
      for (let i = 0; i + 1 < points.length; i += 2) {
        const a = points[i]!;
        const b = points[i + 1]!;
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, phase });
        phase += Math.hypot(b.x - a.x, b.y - a.y);
      }
    }
  return segments;
}
