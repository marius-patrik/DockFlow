import sharp from 'sharp';
import type { ImageLayer } from './image-core';
import {
  applyGalleryFilterRaw,
  GALLERY_FILTER_IDS,
  type GalleryFilterId,
} from './image-filter-gallery';

/**
 * Image slice 4: retouch + classic filters (docs/plans/photoshop-editor.md
 * §8 slice 4). Pure server pixel work on raw RGBA buffers; the selection is
 * passed in as a per-pixel alpha mask (0..1) so this module stays free of
 * the document model and the compositor can reuse it for smart filters.
 * Every operation is deterministic (seeded noise) and selection-aware.
 */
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

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Deterministic PRNG (mulberry32) so noise/render filters replay identically. */
function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Raw = { data: Buffer; width: number; height: number };

function sampleBilinear(src: Buffer, w: number, h: number, x: number, y: number, out: number[]) {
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
function separable(src: Buffer, w: number, h: number, kernel: number[]): Buffer {
  const r = (kernel.length - 1) / 2;
  const tmp = Buffer.from(src);
  const out = Buffer.from(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          const xx = Math.max(0, Math.min(w - 1, x + k));
          sum += src[(y * w + xx) * 4 + c]! * kernel[k + r]!;
        }
        tmp[i + c] = clamp(sum);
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
        out[i + c] = clamp(sum);
      }
    }
  return out;
}

function gaussianKernel(radius: number): number[] {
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

function boxKernel(radius: number): number[] {
  const r = Math.max(1, Math.round(radius));
  return Array.from({ length: r * 2 + 1 }, () => 1 / (r * 2 + 1));
}

function convolve(
  src: Buffer,
  w: number,
  h: number,
  kernel: number[],
  scale: number,
  offset: number,
): Buffer {
  const size = Math.round(Math.sqrt(kernel.length));
  const r = (size - 1) / 2;
  const out = Buffer.from(src);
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
        out[i + c] = clamp(sum / (scale || 1) + offset);
      }
    }
  return out;
}

function medianFilter(src: Buffer, w: number, h: number, radius: number, threshold = 0): Buffer {
  const r = Math.max(1, Math.min(10, Math.round(radius)));
  const out = Buffer.from(src);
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

function remap(
  src: Buffer,
  w: number,
  h: number,
  map: (x: number, y: number) => [number, number],
): Buffer {
  const out = Buffer.from(src);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [sx, sy] = map(x, y);
      sampleBilinear(src, w, h, sx, sy, px);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 4; c++) out[i + c] = clamp(px[c]!);
    }
  return out;
}

function cellFilter(
  src: Buffer,
  w: number,
  h: number,
  cell: number,
  mode: 'average' | 'jitter' | 'points',
  seed: number,
): Buffer {
  const size = Math.max(2, Math.round(cell));
  const out = Buffer.from(src);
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
          for (let c = 0; c < 4; c++) out[i + c] = clamp(avg[c]!);
        }
    }
  return out;
}

/** Value-noise fBm for Clouds / Difference Clouds (seeded, tileable-ish). */
function clouds(src: Buffer, w: number, h: number, seed: number, difference: boolean): Buffer {
  const rand = rng(seed);
  const grids: { size: number; values: Float32Array }[] = [];
  for (let octave = 0; octave < 5; octave++) {
    const size = 2 ** (octave + 2) + 1;
    const values = new Float32Array(size * size);
    for (let i = 0; i < values.length; i++) values[i] = rand();
    grids.push({ size, values });
  }
  const out = Buffer.from(src);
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
      const v = clamp(value * 255);
      for (let c = 0; c < 3; c++) out[i + c] = difference ? Math.abs(src[i + c]! - v) : v;
      out[i + 3] = 255;
    }
  return out;
}

function filterRaw(src: Buffer, w: number, h: number, filter: FilterId, p: FilterParams): Buffer {
  if ((GALLERY_FILTER_IDS as string[]).includes(filter))
    return applyGalleryFilterRaw(src, w, h, filter as GalleryFilterId, p);
  const radius = p.radius ?? 4;
  const amount = p.amount ?? 1;
  const seed = p.seed ?? 1;
  switch (filter) {
    case 'average': {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      const n = w * h;
      for (let i = 0; i < src.length; i += 4) {
        r += src[i]!;
        g += src[i + 1]!;
        b += src[i + 2]!;
        a += src[i + 3]!;
      }
      const out = Buffer.alloc(src.length);
      for (let i = 0; i < src.length; i += 4) {
        out[i] = clamp(r / n);
        out[i + 1] = clamp(g / n);
        out[i + 2] = clamp(b / n);
        out[i + 3] = clamp(a / n);
      }
      return out;
    }
    case 'blur':
      return separable(src, w, h, boxKernel(1));
    case 'blur-more':
      return separable(separable(src, w, h, boxKernel(1)), w, h, boxKernel(1));
    case 'box-blur':
      return separable(src, w, h, boxKernel(radius));
    case 'gaussian-blur':
      return separable(src, w, h, gaussianKernel(radius));
    case 'motion-blur': {
      const dist = Math.max(1, Math.round(p.distance ?? radius * 2));
      const rad = ((p.angle ?? 0) * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const out = Buffer.from(src);
      const px = [0, 0, 0, 0];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const acc = [0, 0, 0];
          for (let s = -dist; s <= dist; s++) {
            sampleBilinear(src, w, h, x + dx * s, y + dy * s, px);
            for (let c = 0; c < 3; c++) acc[c]! += px[c]!;
          }
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) out[i + c] = clamp(acc[c]! / (dist * 2 + 1));
        }
      return out;
    }
    case 'radial-blur': {
      const cx = (p.centerX ?? 0.5) * w;
      const cy = (p.centerY ?? 0.5) * h;
      const steps = 12;
      const spread = (amount * Math.PI) / 180;
      const out = Buffer.from(src);
      const px = [0, 0, 0, 0];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const acc = [0, 0, 0];
          for (let s = 0; s < steps; s++) {
            const a = spread * (s / (steps - 1) - 0.5);
            const cos = Math.cos(a);
            const sin = Math.sin(a);
            sampleBilinear(
              src,
              w,
              h,
              cx + (x - cx) * cos - (y - cy) * sin,
              cy + (x - cx) * sin + (y - cy) * cos,
              px,
            );
            for (let c = 0; c < 3; c++) acc[c]! += px[c]!;
          }
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) out[i + c] = clamp(acc[c]! / steps);
        }
      return out;
    }
    case 'surface-blur':
    case 'smart-blur': {
      // Edge-preserving: bilateral approximation over a small window.
      const r = Math.max(1, Math.min(8, Math.round(radius)));
      const threshold = Math.max(1, p.threshold ?? 25);
      const out = Buffer.from(src);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const acc = [0, 0, 0];
          let weightSum = 0;
          for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++)
            for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++) {
              const j = (yy * w + xx) * 4;
              const diff =
                Math.abs(src[j]! - src[i]!) +
                Math.abs(src[j + 1]! - src[i + 1]!) +
                Math.abs(src[j + 2]! - src[i + 2]!);
              const weight = Math.exp(-(diff * diff) / (2 * threshold * threshold * 9));
              for (let c = 0; c < 3; c++) acc[c]! += src[j + c]! * weight;
              weightSum += weight;
            }
          for (let c = 0; c < 3; c++) out[i + c] = clamp(acc[c]! / weightSum);
        }
      return out;
    }
    case 'sharpen':
      return convolve(src, w, h, [0, -1, 0, -1, 5, -1, 0, -1, 0], 1, 0);
    case 'sharpen-more':
      return convolve(src, w, h, [-1, -1, -1, -1, 9, -1, -1, -1, -1], 1, 0);
    case 'sharpen-edges': {
      const sharp = convolve(src, w, h, [0, -1, 0, -1, 5, -1, 0, -1, 0], 1, 0);
      const edges = filterRaw(src, w, h, 'find-edges', p);
      const out = Buffer.from(src);
      for (let i = 0; i < src.length; i += 4) {
        const e = Math.max(edges[i]!, edges[i + 1]!, edges[i + 2]!) / 255;
        for (let c = 0; c < 3; c++) out[i + c] = clamp(src[i + c]! * (1 - e) + sharp[i + c]! * e);
      }
      return out;
    }
    case 'unsharp-mask':
    case 'smart-sharpen': {
      const blurred = separable(src, w, h, gaussianKernel(radius));
      const threshold = p.threshold ?? 0;
      const out = Buffer.from(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++) {
          const diff = src[i + c]! - blurred[i + c]!;
          out[i + c] =
            Math.abs(diff) > threshold ? clamp(src[i + c]! + diff * amount) : src[i + c]!;
        }
      return out;
    }
    case 'add-noise': {
      const rand = rng(seed);
      const out = Buffer.from(src);
      const strength = amount * 127;
      for (let i = 0; i < src.length; i += 4) {
        if (!src[i + 3]) continue;
        const mono = (rand() * 2 - 1) * strength;
        for (let c = 0; c < 3; c++)
          out[i + c] = clamp(src[i + c]! + (p.monochromatic ? mono : (rand() * 2 - 1) * strength));
      }
      return out;
    }
    case 'despeckle':
      return medianFilter(src, w, h, 1);
    case 'median':
      return medianFilter(src, w, h, radius);
    case 'dust-scratches':
      return medianFilter(src, w, h, radius, p.threshold ?? 10);
    case 'reduce-noise': {
      const denoised = filterRaw(src, w, h, 'surface-blur', {
        radius: Math.max(1, radius),
        threshold: 20 + amount * 30,
      });
      const out = Buffer.from(src);
      for (let i = 0; i < src.length; i++)
        out[i] = clamp(src[i]! * (1 - clamp01(amount)) + denoised[i]! * clamp01(amount));
      return out;
    }
    case 'mosaic':
      return cellFilter(src, w, h, p.cellSize ?? radius * 2, 'average', seed);
    case 'crystallize':
      return cellFilter(src, w, h, p.cellSize ?? radius * 2, 'jitter', seed);
    case 'pointillize':
      return cellFilter(src, w, h, p.cellSize ?? radius * 2, 'points', seed);
    case 'facet': {
      const quantised = Buffer.from(src);
      const levels = Math.max(2, Math.round(amount * 8) || 8);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++)
          quantised[i + c] = clamp(
            Math.round((src[i + c]! / 255) * (levels - 1)) * (255 / (levels - 1)),
          );
      return medianFilter(quantised, w, h, Math.max(1, radius / 2));
    }
    case 'fragment': {
      const out = Buffer.from(src);
      const d = Math.max(1, Math.round(radius));
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) {
            let sum = src[i + c]!;
            for (const [dx, dy] of [
              [d, 0],
              [-d, 0],
              [0, d],
              [0, -d],
            ] as const) {
              const xx = Math.max(0, Math.min(w - 1, x + dx));
              const yy = Math.max(0, Math.min(h - 1, y + dy));
              sum += src[(yy * w + xx) * 4 + c]!;
            }
            out[i + c] = clamp(sum / 5);
          }
        }
      return out;
    }
    case 'mezzotint': {
      const rand = rng(seed);
      const out = Buffer.from(src);
      for (let i = 0; i < src.length; i += 4) {
        const lum = (0.299 * src[i]! + 0.587 * src[i + 1]! + 0.114 * src[i + 2]!) / 255;
        const v = rand() < lum ? 255 : 0;
        out[i] = v;
        out[i + 1] = v;
        out[i + 2] = v;
      }
      return out;
    }
    case 'pinch':
    case 'spherize': {
      const cx = (p.centerX ?? 0.5) * w;
      const cy = (p.centerY ?? 0.5) * h;
      const maxR = Math.max(w, h) / 2;
      const strength = clamp01(Math.abs(amount)) * Math.sign(amount || 1);
      return remap(src, w, h, (x, y) => {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.hypot(dx, dy) / maxR;
        if (d >= 1) return [x, y];
        const factor =
          filter === 'pinch'
            ? 1 + strength * (1 - d) * (1 - d)
            : 1 - strength * Math.sin((d * Math.PI) / 2) * 0.5;
        return [cx + dx * factor, cy + dy * factor];
      });
    }
    case 'twirl': {
      const cx = (p.centerX ?? 0.5) * w;
      const cy = (p.centerY ?? 0.5) * h;
      const maxR = Math.max(w, h) / 2;
      const angle = ((p.angle ?? 90) * Math.PI) / 180;
      return remap(src, w, h, (x, y) => {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.hypot(dx, dy) / maxR;
        if (d >= 1) return [x, y];
        const a = angle * (1 - d) * (1 - d);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
      });
    }
    case 'ripple':
      return remap(src, w, h, (x, y) => [
        x + Math.sin((y / Math.max(1, radius * 4)) * Math.PI * 2) * amount * 4,
        y + Math.cos((x / Math.max(1, radius * 4)) * Math.PI * 2) * amount * 4,
      ]);
    case 'wave':
      return remap(src, w, h, (x, y) => [
        x + Math.sin((y / Math.max(2, radius * 6)) * Math.PI * 2) * amount * 8,
        y + Math.sin((x / Math.max(2, radius * 6)) * Math.PI * 2) * amount * 8,
      ]);
    case 'zigzag': {
      const cx = (p.centerX ?? 0.5) * w;
      const cy = (p.centerY ?? 0.5) * h;
      return remap(src, w, h, (x, y) => {
        const d = Math.hypot(x - cx, y - cy);
        const shift = Math.sin((d / Math.max(2, radius * 3)) * Math.PI * 2) * amount * 4;
        const scale = d ? (d + shift) / d : 1;
        return [cx + (x - cx) * scale, cy + (y - cy) * scale];
      });
    }
    case 'polar-coordinates': {
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(w, h) / 2;
      return remap(src, w, h, (x, y) => {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.hypot(dx, dy) / maxR;
        const a = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2);
        return [a * w, d * h];
      });
    }
    case 'shear':
      return remap(src, w, h, (x, y) => [x + Math.sin((y / h) * Math.PI) * amount * w * 0.1, y]);
    case 'diffuse': {
      const rand = rng(seed);
      const d = Math.max(1, radius);
      return remap(src, w, h, (x, y) => [x + (rand() * 2 - 1) * d, y + (rand() * 2 - 1) * d]);
    }
    case 'emboss': {
      const rad = ((p.angle ?? 135) * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const kernel = [-dx - dy, -dy, dx - dy, -dx, 1, dx, -dx + dy, dy, dx + dy].map(
        (v) => v * amount,
      );
      kernel[4] = 1;
      return convolve(src, w, h, kernel, 1, 128);
    }
    case 'find-edges': {
      const gx = convolve(src, w, h, [-1, 0, 1, -2, 0, 2, -1, 0, 1], 1, 0);
      const gy = convolve(src, w, h, [-1, -2, -1, 0, 0, 0, 1, 2, 1], 1, 0);
      const out = Buffer.from(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++) out[i + c] = clamp(255 - Math.hypot(gx[i + c]!, gy[i + c]!));
      return out;
    }
    case 'solarize': {
      const threshold = p.threshold ?? 128;
      const out = Buffer.from(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++)
          out[i + c] = src[i + c]! > threshold ? 255 - src[i + c]! : src[i + c]!;
      return out;
    }
    case 'trace-contour': {
      const threshold = p.threshold ?? 128;
      const out = Buffer.alloc(src.length);
      const lum = (x: number, y: number) => {
        const i = (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4;
        return 0.299 * src[i]! + 0.587 * src[i + 1]! + 0.114 * src[i + 2]!;
      };
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const here = lum(x, y) > threshold;
          const edge = here !== lum(x + 1, y) > threshold || here !== lum(x, y + 1) > threshold;
          const v = edge ? 0 : 255;
          out[i] = v;
          out[i + 1] = v;
          out[i + 2] = v;
          out[i + 3] = src[i + 3]!;
        }
      return out;
    }
    case 'wind': {
      const out = Buffer.from(src);
      const rand = rng(seed);
      const length = Math.max(2, Math.round(radius * 3));
      for (let y = 0; y < h; y++) {
        if (rand() > 0.5) continue;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const lum = 0.299 * src[i]! + 0.587 * src[i + 1]! + 0.114 * src[i + 2]!;
          if (lum > 200) continue;
          for (let s = 1; s <= length && x + s < w; s++) {
            const j = (y * w + x + s) * 4;
            const fade = 1 - s / (length + 1);
            for (let c = 0; c < 3; c++)
              out[j + c] = clamp(out[j + c]! * (1 - fade * 0.5) + src[i + c]! * fade * 0.5);
          }
        }
      }
      return out;
    }
    case 'clouds':
      return clouds(src, w, h, seed, false);
    case 'difference-clouds':
      return clouds(src, w, h, seed, true);
    case 'lens-flare': {
      const cx = (p.centerX ?? 0.7) * w;
      const cy = (p.centerY ?? 0.3) * h;
      const out = Buffer.from(src);
      const maxR = Math.max(w, h) * 0.6;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - cx, y - cy);
          const glow = Math.max(0, 1 - d / maxR) ** 3 * amount;
          const ring = Math.max(0, 1 - Math.abs(d - maxR * 0.35) / 6) * 0.3 * amount;
          const i = (y * w + x) * 4;
          out[i] = clamp(src[i]! + (glow + ring) * 255);
          out[i + 1] = clamp(src[i + 1]! + (glow * 0.95 + ring * 0.8) * 255);
          out[i + 2] = clamp(src[i + 2]! + (glow * 0.85 + ring * 0.6) * 255);
        }
      return out;
    }
    case 'custom': {
      const kernel = p.kernel?.length === 25 ? p.kernel : [0, 0, 0, 0, 1, 0, 0, 0, 0];
      return convolve(src, w, h, kernel, p.kernelScale ?? 1, p.kernelOffset ?? 0);
    }
    case 'high-pass': {
      const blurred = separable(src, w, h, gaussianKernel(radius));
      const out = Buffer.from(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++) out[i + c] = clamp(src[i + c]! - blurred[i + c]! + 128);
      return out;
    }
    case 'maximum':
    case 'minimum': {
      const r = Math.max(1, Math.min(20, Math.round(radius)));
      const out = Buffer.from(src);
      const pick = filter === 'maximum' ? Math.max : Math.min;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) {
            let v = src[i + c]!;
            for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++)
              for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++)
                v = pick(v, src[(yy * w + xx) * 4 + c]!);
            out[i + c] = v;
          }
        }
      return out;
    }
    case 'offset': {
      const dx = Math.round(p.offsetX ?? 0);
      const dy = Math.round(p.offsetY ?? 0);
      const out = Buffer.alloc(src.length);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let sx = x - dx;
          let sy = y - dy;
          if (p.wrap === 'wrap') {
            sx = ((sx % w) + w) % w;
            sy = ((sy % h) + h) % h;
          } else if (p.wrap === 'repeat') {
            sx = Math.max(0, Math.min(w - 1, sx));
            sy = Math.max(0, Math.min(h - 1, sy));
          } else if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          const i = (y * w + x) * 4;
          const j = (sy * w + sx) * 4;
          for (let c = 0; c < 4; c++) out[i + c] = src[j + c]!;
        }
      return out;
    }
    default:
      return src;
  }
}

/** Apply a filter to raw RGBA, blended through the selection mask. */
export function applyFilterRaw(
  data: Buffer,
  width: number,
  height: number,
  filter: FilterId,
  params: FilterParams,
  mask?: Float32Array | null,
  opacity = 1,
): Buffer {
  const filtered = filterRaw(data, width, height, filter, params);
  if (!mask && opacity >= 1) return filtered;
  const out = Buffer.from(data);
  for (let p = 0; p < width * height; p++) {
    const a = clamp01((mask ? mask[p]! : 1) * opacity);
    if (a <= 0) continue;
    const i = p * 4;
    for (let c = 0; c < 4; c++) out[i + c] = clamp(data[i + c]! * (1 - a) + filtered[i + c]! * a);
  }
  return out;
}

async function rawOf(pngBase64: string): Promise<Raw> {
  const { data, info } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function pngOf(raw: Raw): Promise<string> {
  return (
    await sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}

export async function applyFilterToLayer(
  layer: ImageLayer,
  filter: FilterId,
  params: FilterParams,
  mask?: Float32Array | null,
): Promise<ImageLayer> {
  const raw = await rawOf(layer.pngBase64);
  const data = applyFilterRaw(raw.data, raw.width, raw.height, filter, params, mask);
  return { ...layer, pngBase64: await pngOf({ ...raw, data }) };
}

export type RetouchTool =
  | 'clone'
  | 'heal'
  | 'spot-heal'
  | 'blur'
  | 'sharpen'
  | 'smudge'
  | 'dodge'
  | 'burn'
  | 'sponge-saturate'
  | 'sponge-desaturate'
  | 'liquify-forward'
  | 'liquify-twirl'
  | 'liquify-pucker'
  | 'liquify-bloat'
  | 'red-eye';

export interface RetouchStroke {
  tool: RetouchTool;
  points: { x: number; y: number }[];
  size: number;
  hardness: number;
  /** 0..1 strength/exposure/flow. */
  strength: number;
  /** Clone/heal source anchor (Alt-click); offset = source - first point. */
  source?: { x: number; y: number } | undefined;
  /** Dodge/burn tonal range. */
  range?: 'shadows' | 'midtones' | 'highlights' | undefined;
  /** Liquify twirl direction / red-eye pupil radius scale. */
  amount?: number | undefined;
}

/** Local mean colour around a point (for healing colour matching). */
function localMean(src: Buffer, w: number, h: number, cx: number, cy: number, r: number) {
  const acc = [0, 0, 0];
  let n = 0;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
      if (Math.hypot(x - cx, y - cy) > r) continue;
      const i = (y * w + x) * 4;
      if (!src[i + 3]) continue;
      for (let c = 0; c < 3; c++) acc[c]! += src[i + c]!;
      n++;
    }
  return n ? acc.map((v) => v / n) : [0, 0, 0];
}

/**
 * Retouch stroke engine. Dabs are interpolated along the stroke like the
 * brush; each dab reads from the stroke-start snapshot (clone/heal/liquify)
 * or the evolving buffer (smudge/dodge/burn/sponge), respecting selection.
 */
export async function applyRetouchStroke(
  layer: ImageLayer,
  stroke: RetouchStroke,
  mask?: Float32Array | null,
): Promise<ImageLayer> {
  const raw = await rawOf(layer.pngBase64);
  const { width: w, height: h } = raw;
  const snapshot = Buffer.from(raw.data);
  const data = raw.data;
  const radius = Math.max(0.5, stroke.size / 2);
  const strength = clamp01(stroke.strength);
  const first = stroke.points[0] ?? { x: 0, y: 0 };
  const offset = stroke.source
    ? { x: stroke.source.x - first.x, y: stroke.source.y - first.y }
    : { x: radius * 3, y: 0 };
  const blurred =
    stroke.tool === 'blur' ? separable(snapshot, w, h, gaussianKernel(radius / 2)) : null;
  const sharpened =
    stroke.tool === 'sharpen'
      ? filterRaw(snapshot, w, h, 'unsharp-mask', { radius: 2, amount: 1.5 })
      : null;
  const px = [0, 0, 0, 0];
  let smudgeCarry: number[] | null = null;

  const dab = (cx: number, cy: number, moveX: number, moveY: number) => {
    const healShift =
      stroke.tool === 'heal' || stroke.tool === 'spot-heal'
        ? (() => {
            const dest = localMean(snapshot, w, h, cx, cy, radius * 1.6);
            const srcMean =
              stroke.tool === 'heal'
                ? localMean(snapshot, w, h, cx + offset.x, cy + offset.y, radius * 1.6)
                : dest;
            return dest.map((v, c) => v - srcMean[c]!);
          })()
        : [0, 0, 0];
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(w - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(h - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d > 1) continue;
        const falloff =
          d <= stroke.hardness
            ? 1
            : 1 - (d - stroke.hardness) / Math.max(0.01, 1 - stroke.hardness);
        const a = falloff * strength * (mask ? mask[y * w + x]! : 1);
        if (a <= 0) continue;
        const i = (y * w + x) * 4;
        const blendTo = (r: number, g: number, b: number, alpha?: number) => {
          data[i] = clamp(data[i]! * (1 - a) + r * a);
          data[i + 1] = clamp(data[i + 1]! * (1 - a) + g * a);
          data[i + 2] = clamp(data[i + 2]! * (1 - a) + b * a);
          if (alpha !== undefined) data[i + 3] = clamp(data[i + 3]! * (1 - a) + alpha * a);
        };
        switch (stroke.tool) {
          case 'clone':
          case 'heal': {
            sampleBilinear(snapshot, w, h, x + offset.x, y + offset.y, px);
            blendTo(px[0]! + healShift[0]!, px[1]! + healShift[1]!, px[2]! + healShift[2]!, px[3]);
            break;
          }
          case 'spot-heal': {
            // Proximity match: mirror across the dab centre, colour-matched
            // to the surrounding ring (healShift is zero; ring mean used).
            sampleBilinear(snapshot, w, h, 2 * cx - x, 2 * cy - y, px);
            blendTo(px[0]!, px[1]!, px[2]!, px[3]);
            break;
          }
          case 'blur':
            blendTo(blurred![i]!, blurred![i + 1]!, blurred![i + 2]!);
            break;
          case 'sharpen':
            blendTo(sharpened![i]!, sharpened![i + 1]!, sharpened![i + 2]!);
            break;
          case 'smudge': {
            if (!smudgeCarry)
              smudgeCarry = [snapshot[i]!, snapshot[i + 1]!, snapshot[i + 2]!, snapshot[i + 3]!];
            blendTo(smudgeCarry[0]!, smudgeCarry[1]!, smudgeCarry[2]!, smudgeCarry[3]);
            for (let c = 0; c < 4; c++)
              smudgeCarry[c] = smudgeCarry[c]! * 0.92 + data[i + c]! * 0.08;
            break;
          }
          case 'dodge':
          case 'burn': {
            const lum = (0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!) / 255;
            const rangeWeight =
              stroke.range === 'shadows'
                ? (1 - lum) ** 2
                : stroke.range === 'highlights'
                  ? lum ** 2
                  : 1 - Math.abs(lum - 0.5) * 2;
            const exposure = a * rangeWeight * 0.5;
            for (let c = 0; c < 3; c++)
              data[i + c] =
                stroke.tool === 'dodge'
                  ? clamp(data[i + c]! + (255 - data[i + c]!) * exposure)
                  : clamp(data[i + c]! * (1 - exposure));
            break;
          }
          case 'sponge-saturate':
          case 'sponge-desaturate': {
            const gray = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
            const dir = stroke.tool === 'sponge-saturate' ? 1 : -1;
            for (let c = 0; c < 3; c++)
              data[i + c] = clamp(data[i + c]! + (data[i + c]! - gray) * dir * a * 0.8);
            break;
          }
          case 'liquify-forward':
          case 'liquify-twirl':
          case 'liquify-pucker':
          case 'liquify-bloat': {
            const dx = x - cx;
            const dy = y - cy;
            const fall = (1 - d * d) * strength;
            let sx = x;
            let sy = y;
            if (stroke.tool === 'liquify-forward') {
              sx = x - moveX * fall;
              sy = y - moveY * fall;
            } else if (stroke.tool === 'liquify-twirl') {
              const angle = fall * 0.6 * Math.sign(stroke.amount ?? 1);
              const cos = Math.cos(angle);
              const sin = Math.sin(angle);
              sx = cx + dx * cos - dy * sin;
              sy = cy + dx * sin + dy * cos;
            } else {
              const scale =
                stroke.tool === 'liquify-pucker' ? 1 + fall * 0.5 : Math.max(0.2, 1 - fall * 0.5);
              sx = cx + dx * scale;
              sy = cy + dy * scale;
            }
            sampleBilinear(snapshot, w, h, sx, sy, px);
            // Liquify replaces pixels outright inside the brush (no alpha blend).
            const mixA = Math.max(a, falloff * (mask ? mask[y * w + x]! : 1));
            data[i] = clamp(data[i]! * (1 - mixA) + px[0]! * mixA);
            data[i + 1] = clamp(data[i + 1]! * (1 - mixA) + px[1]! * mixA);
            data[i + 2] = clamp(data[i + 2]! * (1 - mixA) + px[2]! * mixA);
            data[i + 3] = clamp(data[i + 3]! * (1 - mixA) + px[3]! * mixA);
            break;
          }
          case 'red-eye': {
            const r = data[i]!;
            const g = data[i + 1]!;
            const b = data[i + 2]!;
            if (r > 80 && r > g * 1.4 && r > b * 1.4) {
              const target = (g + b) / 2;
              blendTo(target, g, b);
            }
            break;
          }
        }
      }
  };

  let prev = stroke.points[0];
  if (prev) dab(prev.x, prev.y, 0, 0);
  for (const point of stroke.points.slice(1)) {
    const dist = Math.hypot(point.x - prev!.x, point.y - prev!.y);
    const steps = Math.max(1, Math.floor(dist / Math.max(1, radius * 0.25)));
    for (let s = 1; s <= steps; s++)
      dab(
        prev!.x + ((point.x - prev!.x) * s) / steps,
        prev!.y + ((point.y - prev!.y) * s) / steps,
        (point.x - prev!.x) / steps,
        (point.y - prev!.y) / steps,
      );
    prev = point;
  }
  return { ...layer, pngBase64: await pngOf({ data, width: w, height: h }) };
}

/**
 * Content-aware fill: diffusion inpainting of the masked region.
 * Unknown pixels seed from the nearest known pixel (multi-source BFS),
 * then Gauss–Seidel Laplace sweeps relax them into a smooth continuation
 * of the boundary colours/texture gradient. Deterministic, server-side.
 */
export async function contentAwareFillLayer(
  layer: ImageLayer,
  mask: Float32Array,
): Promise<ImageLayer> {
  const raw = await rawOf(layer.pngBase64);
  const { width: w, height: h } = raw;
  const data = raw.data;
  const unknown = new Uint8Array(w * h);
  let unknownCount = 0;
  for (let p = 0; p < w * h; p++)
    if (mask[p]! > 0.5) {
      unknown[p] = 1;
      unknownCount++;
    }
  if (!unknownCount || unknownCount === w * h) return layer;
  // BFS seed: nearest known colour.
  const queue: number[] = [];
  const seeded = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++)
    if (!unknown[p]) {
      seeded[p] = 1;
      queue.push(p);
    }
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head]!;
    const x = p % w;
    const y = Math.floor(p / w);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const q = yy * w + xx;
      if (seeded[q]) continue;
      seeded[q] = 1;
      for (let c = 0; c < 4; c++) data[q * 4 + c] = data[p * 4 + c]!;
      queue.push(q);
    }
  }
  // Laplace relaxation; sweeps scale with region size, capped for latency.
  const sweeps = Math.max(20, Math.min(400, Math.round(Math.sqrt(unknownCount) * 4)));
  for (let sweep = 0; sweep < sweeps; sweep++) {
    const forward = sweep % 2 === 0;
    for (let yi = 0; yi < h; yi++) {
      const y = forward ? yi : h - 1 - yi;
      for (let xi = 0; xi < w; xi++) {
        const x = forward ? xi : w - 1 - xi;
        const p = y * w + x;
        if (!unknown[p]) continue;
        const i = p * 4;
        let n = 0;
        const acc = [0, 0, 0, 0];
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = (yy * w + xx) * 4;
          for (let c = 0; c < 4; c++) acc[c]! += data[j + c]!;
          n++;
        }
        if (n) for (let c = 0; c < 4; c++) data[i + c] = clamp(acc[c]! / n);
      }
    }
  }
  return { ...layer, pngBase64: await pngOf({ data, width: w, height: h }) };
}

/**
 * Patch tool: copy pixels from an offset source into the selection with
 * healing colour matching (destination boundary mean vs source mean),
 * feathered by the selection mask. Without an offset it is content-aware.
 */
export async function patchLayer(
  layer: ImageLayer,
  mask: Float32Array,
  offset: { x: number; y: number } | null,
  transparent = false,
): Promise<ImageLayer> {
  if (!offset) return contentAwareFillLayer(layer, mask);
  const raw = await rawOf(layer.pngBase64);
  const { width: w, height: h } = raw;
  const snapshot = Buffer.from(raw.data);
  const data = raw.data;
  // Colour match from selection centroid means.
  let cx = 0;
  let cy = 0;
  let n = 0;
  for (let p = 0; p < w * h; p++)
    if (mask[p]! > 0.5) {
      cx += p % w;
      cy += Math.floor(p / w);
      n++;
    }
  if (!n) return layer;
  cx /= n;
  cy /= n;
  const destMean = localMean(snapshot, w, h, cx, cy, Math.sqrt(n) * 1.2);
  const srcMean = localMean(snapshot, w, h, cx + offset.x, cy + offset.y, Math.sqrt(n) * 1.2);
  const shift = transparent ? [0, 0, 0] : destMean.map((v, c) => v - srcMean[c]!);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = mask[y * w + x]!;
      if (a <= 0) continue;
      sampleBilinear(snapshot, w, h, x + offset.x, y + offset.y, px);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++)
        data[i + c] = clamp(data[i + c]! * (1 - a) + (px[c]! + shift[c]!) * a);
      data[i + 3] = clamp(data[i + 3]! * (1 - a) + px[3]! * a);
    }
  return { ...layer, pngBase64: await pngOf({ data, width: w, height: h }) };
}
