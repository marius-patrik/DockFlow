/** Part 2 of 3 — split from ../image-filters.ts; entry re-exports all parts. */
import sharp from 'sharp';
import type { ImageLayer } from '../image-core';
import {
  allocPixels,
  clonePixels,
  loadLayerPixels,
  type PixelData,
  quantizer,
} from '../image-depth';
import {
  applyGalleryFilterRaw,
  GALLERY_FILTER_IDS,
  type GalleryFilterId,
} from '../image-filter-gallery';
import type { FilterId, FilterParams, Raw } from './part-01';
import {
  boxKernel,
  cellFilter,
  clamp01,
  clouds,
  convolve,
  gaussianKernel,
  medianFilter,
  remap,
  rng,
  sampleBilinear,
  separable,
} from './part-01';

export function filterRaw(
  src: PixelData,
  w: number,
  h: number,
  filter: FilterId,
  p: FilterParams,
): PixelData {
  const q = quantizer(src);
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
      const out = allocPixels(src, src.length);
      for (let i = 0; i < src.length; i += 4) {
        out[i] = q(r / n);
        out[i + 1] = q(g / n);
        out[i + 2] = q(b / n);
        out[i + 3] = q(a / n);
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
      const out = clonePixels(src);
      const px = [0, 0, 0, 0];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const acc = [0, 0, 0];
          for (let s = -dist; s <= dist; s++) {
            sampleBilinear(src, w, h, x + dx * s, y + dy * s, px);
            for (let c = 0; c < 3; c++) acc[c]! += px[c]!;
          }
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) out[i + c] = q(acc[c]! / (dist * 2 + 1));
        }
      return out;
    }
    case 'radial-blur': {
      const cx = (p.centerX ?? 0.5) * w;
      const cy = (p.centerY ?? 0.5) * h;
      const steps = 12;
      const spread = (amount * Math.PI) / 180;
      const out = clonePixels(src);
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
          for (let c = 0; c < 3; c++) out[i + c] = q(acc[c]! / steps);
        }
      return out;
    }
    case 'surface-blur':
    case 'smart-blur': {
      // Edge-preserving: bilateral approximation over a small window.
      const r = Math.max(1, Math.min(8, Math.round(radius)));
      const threshold = Math.max(1, p.threshold ?? 25);
      const out = clonePixels(src);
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
          for (let c = 0; c < 3; c++) out[i + c] = q(acc[c]! / weightSum);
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
      const out = clonePixels(src);
      for (let i = 0; i < src.length; i += 4) {
        const e = Math.max(edges[i]!, edges[i + 1]!, edges[i + 2]!) / 255;
        for (let c = 0; c < 3; c++) out[i + c] = q(src[i + c]! * (1 - e) + sharp[i + c]! * e);
      }
      return out;
    }
    case 'unsharp-mask':
    case 'smart-sharpen': {
      const blurred = separable(src, w, h, gaussianKernel(radius));
      const threshold = p.threshold ?? 0;
      const out = clonePixels(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++) {
          const diff = src[i + c]! - blurred[i + c]!;
          out[i + c] = Math.abs(diff) > threshold ? q(src[i + c]! + diff * amount) : src[i + c]!;
        }
      return out;
    }
    case 'add-noise': {
      const rand = rng(seed);
      const out = clonePixels(src);
      const strength = amount * 127;
      for (let i = 0; i < src.length; i += 4) {
        if (!src[i + 3]) continue;
        const mono = (rand() * 2 - 1) * strength;
        for (let c = 0; c < 3; c++)
          out[i + c] = q(src[i + c]! + (p.monochromatic ? mono : (rand() * 2 - 1) * strength));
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
      const out = clonePixels(src);
      for (let i = 0; i < src.length; i++)
        out[i] = q(src[i]! * (1 - clamp01(amount)) + denoised[i]! * clamp01(amount));
      return out;
    }
    case 'mosaic':
      return cellFilter(src, w, h, p.cellSize ?? radius * 2, 'average', seed);
    case 'crystallize':
      return cellFilter(src, w, h, p.cellSize ?? radius * 2, 'jitter', seed);
    case 'pointillize':
      return cellFilter(src, w, h, p.cellSize ?? radius * 2, 'points', seed);
    case 'facet': {
      const quantised = clonePixels(src);
      const levels = Math.max(2, Math.round(amount * 8) || 8);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++)
          quantised[i + c] = q(
            Math.round((src[i + c]! / 255) * (levels - 1)) * (255 / (levels - 1)),
          );
      return medianFilter(quantised, w, h, Math.max(1, radius / 2));
    }
    case 'fragment': {
      const out = clonePixels(src);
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
            out[i + c] = q(sum / 5);
          }
        }
      return out;
    }
    case 'mezzotint': {
      const rand = rng(seed);
      const out = clonePixels(src);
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
      const out = clonePixels(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++) out[i + c] = q(255 - Math.hypot(gx[i + c]!, gy[i + c]!));
      return out;
    }
    case 'solarize': {
      const threshold = p.threshold ?? 128;
      const out = clonePixels(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++)
          out[i + c] = src[i + c]! > threshold ? 255 - src[i + c]! : src[i + c]!;
      return out;
    }
    case 'trace-contour': {
      const threshold = p.threshold ?? 128;
      const out = allocPixels(src, src.length);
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
      const out = clonePixels(src);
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
              out[j + c] = q(out[j + c]! * (1 - fade * 0.5) + src[i + c]! * fade * 0.5);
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
      const out = clonePixels(src);
      const maxR = Math.max(w, h) * 0.6;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - cx, y - cy);
          const glow = Math.max(0, 1 - d / maxR) ** 3 * amount;
          const ring = Math.max(0, 1 - Math.abs(d - maxR * 0.35) / 6) * 0.3 * amount;
          const i = (y * w + x) * 4;
          out[i] = q(src[i]! + (glow + ring) * 255);
          out[i + 1] = q(src[i + 1]! + (glow * 0.95 + ring * 0.8) * 255);
          out[i + 2] = q(src[i + 2]! + (glow * 0.85 + ring * 0.6) * 255);
        }
      return out;
    }
    case 'custom': {
      const kernel = p.kernel?.length === 25 ? p.kernel : [0, 0, 0, 0, 1, 0, 0, 0, 0];
      return convolve(src, w, h, kernel, p.kernelScale ?? 1, p.kernelOffset ?? 0);
    }
    case 'high-pass': {
      const blurred = separable(src, w, h, gaussianKernel(radius));
      const out = clonePixels(src);
      for (let i = 0; i < src.length; i += 4)
        for (let c = 0; c < 3; c++) out[i + c] = q(src[i + c]! - blurred[i + c]! + 128);
      return out;
    }
    case 'maximum':
    case 'minimum': {
      const r = Math.max(1, Math.min(20, Math.round(radius)));
      const out = clonePixels(src);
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
      const out = allocPixels(src, src.length);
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

/**
 * Apply a filter to raw RGBA, blended through the selection mask.
 * Float data is encoded-space master pixels: the kernel runs
 * unclamped and the result stays float; 8-bit data is unchanged.
 */
export function applyFilterRaw(
  data: Buffer,
  width: number,
  height: number,
  filter: FilterId,
  params: FilterParams,
  mask?: Float32Array | null,
  opacity?: number,
): Buffer;
export function applyFilterRaw(
  data: Float32Array,
  width: number,
  height: number,
  filter: FilterId,
  params: FilterParams,
  mask?: Float32Array | null,
  opacity?: number,
): Float32Array;
export function applyFilterRaw(
  data: PixelData,
  width: number,
  height: number,
  filter: FilterId,
  params: FilterParams,
  mask?: Float32Array | null,
  opacity?: number,
): PixelData;
export function applyFilterRaw(
  data: PixelData,
  width: number,
  height: number,
  filter: FilterId,
  params: FilterParams,
  mask?: Float32Array | null,
  opacity = 1,
): PixelData {
  const q = quantizer(data);
  const filtered = filterRaw(data, width, height, filter, params);
  if (!mask && opacity >= 1) return filtered;
  const out = clonePixels(data);
  for (let p = 0; p < width * height; p++) {
    const a = clamp01((mask ? mask[p]! : 1) * opacity);
    if (a <= 0) continue;
    const i = p * 4;
    for (let c = 0; c < 4; c++) out[i + c] = q(data[i + c]! * (1 - a) + filtered[i + c]! * a);
  }
  return out;
}

export async function rawOf(pngBase64: string): Promise<Raw> {
  const { data, info } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export async function pngOf(raw: Raw): Promise<string> {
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
  // The kernel runs on the layer's own pixels: encoded float master
  // when one exists (unclamped), the 8-bit preview otherwise.
  const pixels = await loadLayerPixels(layer);
  const data = applyFilterRaw(pixels.data, pixels.width, pixels.height, filter, params, mask);
  return { ...layer, ...(await pixels.commit(data)) };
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
export function localMean(src: PixelData, w: number, h: number, cx: number, cy: number, r: number) {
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
