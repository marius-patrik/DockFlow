/**
 * Image slice 30 (§45): pure alpha-mask engine. Masks are
 * Float32Array(width*height) with values 0..1 (1 = fully selected).
 * Every operation returns a new mask; inputs are never mutated.
 */

export interface Mask {
  width: number;
  height: number;
  data: Float32Array;
}

export const clamp01 = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

export function makeMask(width: number, height: number, fill = 0): Mask {
  return { width, height, data: new Float32Array(width * height).fill(clamp01(fill)) };
}

export function maskFromBytes(width: number, height: number, bytes: Uint8Array): Mask {
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) data[i] = (bytes[i] ?? 0) / 255;
  return { width, height, data };
}

export function maskToBytes(mask: Mask): Uint8Array {
  const bytes = new Uint8Array(mask.data.length);
  for (let i = 0; i < mask.data.length; i++) bytes[i] = Math.round(clamp01(mask.data[i]!) * 255);
  return bytes;
}

const sameShape = (a: Mask, b: Mask) => {
  if (a.width !== b.width || a.height !== b.height)
    throw new Error(`mask shape mismatch ${a.width}x${a.height} vs ${b.width}x${b.height}`);
};

export type SelectionOp = 'add' | 'subtract' | 'intersect' | 'xor';

/** Selection algebra over partial alpha (Photoshop selection modes). */
export function combineSelection(a: Mask, b: Mask, op: SelectionOp): Mask {
  sameShape(a, b);
  const data = new Float32Array(a.data.length);
  for (let i = 0; i < data.length; i++) {
    const x = clamp01(a.data[i]!);
    const y = clamp01(b.data[i]!);
    data[i] =
      op === 'add'
        ? x + y - x * y
        : op === 'subtract'
          ? x * (1 - y)
          : op === 'intersect'
            ? x * y
            : x + y - 2 * x * y;
  }
  return { width: a.width, height: a.height, data };
}

export function invertMask(mask: Mask): Mask {
  const data = new Float32Array(mask.data.length);
  for (let i = 0; i < data.length; i++) data[i] = 1 - clamp01(mask.data[i]!);
  return { width: mask.width, height: mask.height, data };
}

export function thresholdMask(mask: Mask, level = 0.5): Mask {
  const data = new Float32Array(mask.data.length);
  for (let i = 0; i < data.length; i++) data[i] = mask.data[i]! >= level ? 1 : 0;
  return { width: mask.width, height: mask.height, data };
}

/** Separable gaussian blur; radius in pixels maps to sigma = radius/2. */
export function featherMask(mask: Mask, radius: number): Mask {
  if (!(radius > 0)) return { ...mask, data: new Float32Array(mask.data) };
  const sigma = Math.max(0.1, radius / 2);
  const half = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(half * 2 + 1);
  let sum = 0;
  for (let i = -half; i <= half; i++) {
    kernel[i + half] = Math.exp(-(i * i) / (2 * sigma * sigma));
    sum += kernel[i + half]!;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i]! /= sum;
  const pass = (src: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < mask.height; y++)
      for (let x = 0; x < mask.width; x++) {
        let acc = 0;
        for (let k = -half; k <= half; k++) {
          const sx = horizontal ? Math.max(0, Math.min(mask.width - 1, x + k)) : x;
          const sy = horizontal ? y : Math.max(0, Math.min(mask.height - 1, y + k));
          acc += src[sy * mask.width + sx]! * kernel[k + half]!;
        }
        out[y * mask.width + x] = acc;
      }
    return out;
  };
  return { width: mask.width, height: mask.height, data: pass(pass(mask.data, true), false) };
}

/** Expand (positive px) or contract (negative px) by whole pixels. */
export function expandContractMask(mask: Mask, px: number): Mask {
  const steps = Math.round(Math.abs(px));
  let current: Mask = { ...mask, data: new Float32Array(mask.data) };
  for (let step = 0; step < steps; step++) {
    const data = new Float32Array(current.data.length);
    for (let y = 0; y < mask.height; y++)
      for (let x = 0; x < mask.width; x++) {
        let best = px >= 0 ? 0 : 1;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const sx = x + dx;
            const sy = y + dy;
            const value =
              sx < 0 || sy < 0 || sx >= mask.width || sy >= mask.height
                ? 0
                : current.data[sy * mask.width + sx]!;
            best = px >= 0 ? Math.max(best, value) : Math.min(best, value);
          }
        data[y * mask.width + x] = best;
      }
    current = { width: mask.width, height: mask.height, data };
  }
  return current;
}

/** Smooth: majority filter over the 3x3 neighbourhood, per round. */
export function smoothMask(mask: Mask, rounds = 1): Mask {
  let current = thresholdMask(mask);
  for (let round = 0; round < Math.max(0, Math.round(rounds)); round++) {
    const data = new Float32Array(current.data.length);
    for (let y = 0; y < mask.height; y++)
      for (let x = 0; x < mask.width; x++) {
        let count = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const sx = x + dx;
            const sy = y + dy;
            if (sx >= 0 && sy >= 0 && sx < mask.width && sy < mask.height)
              count += current.data[sy * mask.width + sx]!;
          }
        data[y * mask.width + x] = count >= 5 ? 1 : 0;
      }
    current = { width: mask.width, height: mask.height, data };
  }
  return current;
}

export interface MaskStats {
  coverage: number;
  selectedPixels: number;
  partialPixels: number;
  bounds: { x: number; y: number; width: number; height: number } | null;
  centroid: { x: number; y: number } | null;
  histogram: number[];
}

export function maskStats(mask: Mask): MaskStats {
  let total = 0;
  let selected = 0;
  let partial = 0;
  let minX = mask.width;
  let minY = mask.height;
  let maxX = -1;
  let maxY = -1;
  let cx = 0;
  let cy = 0;
  const histogram = new Array<number>(8).fill(0);
  for (let y = 0; y < mask.height; y++)
    for (let x = 0; x < mask.width; x++) {
      const value = clamp01(mask.data[y * mask.width + x]!);
      total += value;
      cx += value * x;
      cy += value * y;
      histogram[Math.min(7, Math.floor(value * 8))]!++;
      if (value >= 0.5) selected++;
      if (value > 0.001 && value < 0.999) partial++;
      if (value > 0.001) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  return {
    coverage: mask.data.length ? total / mask.data.length : 0,
    selectedPixels: selected,
    partialPixels: partial,
    bounds:
      maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
    centroid: total > 0 ? { x: cx / total, y: cy / total } : null,
    histogram,
  };
}

export type CalculationMode = 'multiply' | 'screen' | 'add' | 'subtract' | 'difference' | 'overlay';

export interface CalculationOptions {
  mode: CalculationMode;
  scale?: number;
  offset?: number;
  invertA?: boolean;
  invertB?: boolean;
  mask?: Mask | null;
}

/** Calculations / Apply Image channel maths with scale + offset. */
export function calculateChannels(a: Mask, b: Mask, options: CalculationOptions): Mask {
  sameShape(a, b);
  if (options.mask) sameShape(a, options.mask);
  const scale = options.scale && options.scale !== 0 ? options.scale : 1;
  const offset = options.offset ?? 0;
  const data = new Float32Array(a.data.length);
  for (let i = 0; i < data.length; i++) {
    const x = options.invertA ? 1 - clamp01(a.data[i]!) : clamp01(a.data[i]!);
    const y = options.invertB ? 1 - clamp01(b.data[i]!) : clamp01(b.data[i]!);
    const blended =
      options.mode === 'multiply'
        ? x * y
        : options.mode === 'screen'
          ? 1 - (1 - x) * (1 - y)
          : options.mode === 'add'
            ? x + y
            : options.mode === 'subtract'
              ? x - y
              : options.mode === 'difference'
                ? Math.abs(x - y)
                : x < 0.5
                  ? 2 * x * y
                  : 1 - 2 * (1 - x) * (1 - y);
    const result = clamp01(blended / scale + offset / 255);
    const weight = options.mask ? clamp01(options.mask.data[i]!) : 1;
    data[i] = clamp01(x * (1 - weight) + result * weight);
  }
  return { width: a.width, height: a.height, data };
}

/** Layer-mask density (0..1) + feather: density 0 reveals everything. */
export function applyMaskDensity(mask: Mask, density: number, featherPx = 0): Mask {
  const feathered = featherPx > 0 ? featherMask(mask, featherPx) : mask;
  const strength = clamp01(density);
  const data = new Float32Array(mask.data.length);
  for (let i = 0; i < data.length; i++)
    data[i] = clamp01(1 - (1 - clamp01(feathered.data[i]!)) * strength);
  return { width: mask.width, height: mask.height, data };
}

export interface QuickMaskOptions {
  colour: { r: number; g: number; b: number };
  opacity: number;
  indicate: 'masked-areas' | 'selected-areas';
}

/** Quick-mask overlay composited over RGBA pixels (server preview). */
export function quickMaskOverlay(
  rgba: Uint8Array,
  mask: Mask,
  options: QuickMaskOptions,
): Uint8Array {
  const out = new Uint8Array(rgba);
  const opacity = clamp01(options.opacity);
  for (let i = 0; i < mask.data.length; i++) {
    const selected = clamp01(mask.data[i]!);
    const weight = (options.indicate === 'masked-areas' ? 1 - selected : selected) * opacity;
    out[i * 4] = Math.round(out[i * 4]! * (1 - weight) + options.colour.r * weight);
    out[i * 4 + 1] = Math.round(out[i * 4 + 1]! * (1 - weight) + options.colour.g * weight);
    out[i * 4 + 2] = Math.round(out[i * 4 + 2]! * (1 - weight) + options.colour.b * weight);
  }
  return out;
}
