import { clonePixels, type PixelData, quantizer } from '../image-depth';
import type { GalleryFilterId } from '../image-filter-gallery';

export type ClassicFilterId =
  | 'average'
  | 'blur'
  | 'blur-more'
  | 'box-blur'
  | 'gaussian-blur'
  | 'motion-blur'
  | 'radial-blur'
  | 'surface-blur'
  | 'smart-blur'
  | 'sharpen'
  | 'sharpen-edges'
  | 'sharpen-more'
  | 'unsharp-mask'
  | 'smart-sharpen'
  | 'add-noise'
  | 'despeckle'
  | 'dust-scratches'
  | 'median'
  | 'reduce-noise'
  | 'mosaic'
  | 'crystallize'
  | 'facet'
  | 'fragment'
  | 'mezzotint'
  | 'pointillize'
  | 'pinch'
  | 'spherize'
  | 'twirl'
  | 'ripple'
  | 'wave'
  | 'zigzag'
  | 'polar-coordinates'
  | 'shear'
  | 'diffuse'
  | 'emboss'
  | 'find-edges'
  | 'solarize'
  | 'trace-contour'
  | 'wind'
  | 'clouds'
  | 'difference-clouds'
  | 'lens-flare'
  | 'custom'
  | 'high-pass'
  | 'maximum'
  | 'minimum'
  | 'offset';

/** Every §35 filter: 47 classic + 68 gallery (slice 20). */
export type FilterId = ClassicFilterId | GalleryFilterId;

export interface FilterParams {
  radius?: number | undefined;
  amount?: number | undefined;
  angle?: number | undefined;
  distance?: number | undefined;
  threshold?: number | undefined;
  seed?: number | undefined;
  monochromatic?: boolean | undefined;
  cellSize?: number | undefined;
  centerX?: number | undefined;
  centerY?: number | undefined;
  offsetX?: number | undefined;
  offsetY?: number | undefined;
  wrap?: 'wrap' | 'repeat' | 'transparent' | undefined;
  kernel?: number[] | undefined;
  kernelScale?: number | undefined;
  kernelOffset?: number | undefined;
}

export interface SmartFilter {
  id: string;
  filter: FilterId;
  params: FilterParams;
  enabled: boolean;
  opacity: number;
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Deterministic PRNG (mulberry32) so noise/render filters replay identically. */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Raw = { data: Buffer; width: number; height: number };

export function sampleBilinear(
  src: PixelData,
  w: number,
  h: number,
  x: number,
  y: number,
  out: number[],
) {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = clamp01(x - x0);
  const fy = clamp01(y - y0);
  for (let c = 0; c < 4; c++) {
    const top = src[(y0 * w + x0) * 4 + c]! * (1 - fx) + src[(y0 * w + x1) * 4 + c]! * fx;
    const bot = src[(y1 * w + x0) * 4 + c]! * (1 - fx) + src[(y1 * w + x1) * 4 + c]! * fx;
    out[c] = top * (1 - fy) + bot * fy;
  }
}

/** Separable convolution with a 1-D kernel (edge-clamped), RGB only. */
export function separable(src: PixelData, w: number, h: number, kernel: number[]): PixelData {
  const q = quantizer(src);
  const r = (kernel.length - 1) / 2;
  const tmp = clonePixels(src);
  const out = clonePixels(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          const xx = Math.max(0, Math.min(w - 1, x + k));
          sum += src[(y * w + xx) * 4 + c]! * kernel[k + r]!;
        }
        tmp[i + c] = q(sum);
      }
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          const yy = Math.max(0, Math.min(h - 1, y + k));
          sum += tmp[(yy * w + x) * 4 + c]! * kernel[k + r]!;
        }
        out[i + c] = q(sum);
      }
    }
  return out;
}

export function gaussianKernel(radius: number): number[] {
  const sigma = Math.max(0.3, radius / 2);
  const r = Math.max(1, Math.ceil(radius));
  const kernel: number[] = [];
  let total = 0;
  for (let k = -r; k <= r; k++) {
    const v = Math.exp(-(k * k) / (2 * sigma * sigma));
    kernel.push(v);
    total += v;
  }
  return kernel.map((v) => v / total);
}

export function boxKernel(radius: number): number[] {
  const r = Math.max(1, Math.round(radius));
  return Array.from({ length: r * 2 + 1 }, () => 1 / (r * 2 + 1));
}

export function convolve(
  src: PixelData,
  w: number,
  h: number,
  kernel: number[],
  scale: number,
  offset: number,
): PixelData {
  const q = quantizer(src);
  const size = Math.round(Math.sqrt(kernel.length));
  const r = (size - 1) / 2;
  const out = clonePixels(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let ky = -r; ky <= r; ky++)
          for (let kx = -r; kx <= r; kx++) {
            const xx = Math.max(0, Math.min(w - 1, x + kx));
            const yy = Math.max(0, Math.min(h - 1, y + ky));
            sum += src[(yy * w + xx) * 4 + c]! * kernel[(ky + r) * size + (kx + r)]!;
          }
        out[i + c] = q(sum / (scale || 1) + offset);
      }
    }
  return out;
}

export function medianFilter(
  src: PixelData,
  w: number,
  h: number,
  radius: number,
  threshold = 0,
): PixelData {
  const r = Math.max(1, Math.min(10, Math.round(radius)));
  const out = clonePixels(src);
  const window: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        window.length = 0;
        for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++)
          for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++)
            window.push(src[(yy * w + xx) * 4 + c]!);
        window.sort((a, b) => a - b);
        const med = window[Math.floor(window.length / 2)]!;
        // Dust & Scratches: only replace pixels that differ by > threshold.
        out[i + c] = Math.abs(src[i + c]! - med) > threshold ? med : src[i + c]!;
      }
    }
  return out;
}

export function remap(
  src: PixelData,
  w: number,
  h: number,
  map: (x: number, y: number) => [number, number],
): PixelData {
  const q = quantizer(src);
  const out = clonePixels(src);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [sx, sy] = map(x, y);
      sampleBilinear(src, w, h, sx, sy, px);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 4; c++) out[i + c] = q(px[c]!);
    }
  return out;
}

export function cellFilter(
  src: PixelData,
  w: number,
  h: number,
  cell: number,
  mode: 'average' | 'jitter' | 'points',
  seed: number,
): PixelData {
  const q = quantizer(src);
  const size = Math.max(2, Math.round(cell));
  const out = clonePixels(src);
  const rand = rng(seed);
  for (let cy = 0; cy < h; cy += size)
    for (let cx = 0; cx < w; cx += size) {
      const x1 = Math.min(w, cx + size);
      const y1 = Math.min(h, cy + size);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = cy; y < y1; y++)
        for (let x = cx; x < x1; x++) {
          const i = (y * w + x) * 4;
          r += src[i]!;
          g += src[i + 1]!;
          b += src[i + 2]!;
          a += src[i + 3]!;
          n++;
        }
      if (mode === 'jitter') {
        const jx = Math.max(0, Math.min(w - 1, cx + Math.floor(rand() * size)));
        const jy = Math.max(0, Math.min(h - 1, cy + Math.floor(rand() * size)));
        const i = (jy * w + jx) * 4;
        r = src[i]! * n;
        g = src[i + 1]! * n;
        b = src[i + 2]! * n;
        a = src[i + 3]! * n;
      }
      const avg = [r / n, g / n, b / n, a / n];
      const px = cx + size / 2;
      const py = cy + size / 2;
      for (let y = cy; y < y1; y++)
        for (let x = cx; x < x1; x++) {
          const i = (y * w + x) * 4;
          if (mode === 'points' && Math.hypot(x - px, y - py) > size / 2) continue;
          for (let c = 0; c < 4; c++) out[i + c] = q(avg[c]!);
        }
    }
  return out;
}

/** Value-noise fBm for Clouds / Difference Clouds (seeded, tileable-ish). */
export function clouds(
  src: PixelData,
  w: number,
  h: number,
  seed: number,
  difference: boolean,
): PixelData {
  const q = quantizer(src);
  const rand = rng(seed);
  const grids: { size: number; values: Float32Array }[] = [];
  for (let octave = 0; octave < 5; octave++) {
    const size = 2 ** (octave + 2) + 1;
    const values = new Float32Array(size * size);
    for (let i = 0; i < values.length; i++) values[i] = rand();
    grids.push({ size, values });
  }
  const out = clonePixels(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let value = 0;
      let amp = 0.5;
      for (const grid of grids) {
        const gx = (x / Math.max(1, w - 1)) * (grid.size - 1);
        const gy = (y / Math.max(1, h - 1)) * (grid.size - 1);
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const fx = gx - x0;
        const fy = gy - y0;
        const at = (xx: number, yy: number) =>
          grid.values[Math.min(grid.size - 1, yy) * grid.size + Math.min(grid.size - 1, xx)]!;
        const smooth = (t: number) => t * t * (3 - 2 * t);
        const top = at(x0, y0) * (1 - smooth(fx)) + at(x0 + 1, y0) * smooth(fx);
        const bot = at(x0, y0 + 1) * (1 - smooth(fx)) + at(x0 + 1, y0 + 1) * smooth(fx);
        value += (top * (1 - smooth(fy)) + bot * smooth(fy)) * amp;
        amp /= 2;
      }
      const i = (y * w + x) * 4;
      const v = q(value * 255);
      for (let c = 0; c < 3; c++) out[i + c] = difference ? Math.abs(src[i + c]! - v) : v;
      out[i + 3] = 255;
    }
  return out;
}
