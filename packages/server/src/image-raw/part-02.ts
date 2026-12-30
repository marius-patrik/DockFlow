/** Part 2 of 2 — split from ../image-raw.ts; entry re-exports all parts. */

import { LENS_PROFILES } from '@dockflow/plugin-image/functions/image-raw-panels';
import sharp from 'sharp';
import { segmentMask } from '../image-ai';
import type { ImageDocument, ImageLayer } from '../image-core';
import { floatTiffPixels } from '../image-hdr';
import { developFloatRadiance } from './develop-float-radiance';
import type { RawMask, RawSettings } from './part-01';
import {
  blurRgb,
  clamp,
  clamp255,
  hslToRgb,
  luma,
  rgbToHsl,
  rng,
  s100,
  tonePipeline,
  warpGeometry,
} from './part-01';

/** Local-contrast (texture/clarity/dehaze), detail and effects passes. */
export function finishPipeline(
  src: Float32Array,
  w: number,
  h: number,
  s: RawSettings,
): Float32Array {
  const out = src;
  const local = (radius: number, amount: number, midtoneOnly: boolean) => {
    if (!amount) return;
    const blurred = blurRgb(out, w, h, radius);
    for (let i = 0; i < out.length; i += 4) {
      if (!out[i + 3]) continue;
      const lum = luma(out[i]!, out[i + 1]!, out[i + 2]!) / 255;
      const weight = midtoneOnly ? 1 - Math.abs(lum - 0.5) * 2 : 1;
      for (let c = 0; c < 3; c++)
        out[i + c] = out[i + c]! + (out[i + c]! - blurred[i + c]!) * amount * weight;
    }
  };
  local(2, s100(s.texture) * 0.8, false);
  local(Math.max(4, Math.round(Math.min(w, h) / 40)), s100(s.clarity) * 1.1, true);
  if (s.dehaze) {
    // Dehaze: darken + saturate where local contrast is low (haze veil).
    const amt = s100(s.dehaze);
    const blurred = blurRgb(out, w, h, Math.max(6, Math.round(Math.min(w, h) / 24)));
    for (let i = 0; i < out.length; i += 4) {
      if (!out[i + 3]) continue;
      const veil = luma(blurred[i]!, blurred[i + 1]!, blurred[i + 2]!) / 255;
      for (let c = 0; c < 3; c++) {
        const v = out[i + c]! / 255;
        out[i + c] = ((v - amt * 0.25 * veil) / Math.max(0.2, 1 - amt * 0.25)) * 255;
      }
      const [hh, ss, ll] = rgbToHsl(
        clamp255(out[i]!),
        clamp255(out[i + 1]!),
        clamp255(out[i + 2]!),
      );
      const [r, g, b] = hslToRgb(hh, clamp(ss * (1 + amt * 0.5), 0, 1), ll);
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
    }
  }
  const d = s.detail ?? {};
  if (d.noiseLuminance || d.noiseColor || d.aiDenoise) {
    const radius = 1 + Math.round(clamp(d.noiseSmoothness ?? 50, 0, 100) / 34);
    const blurred = blurRgb(out, w, h, radius);
    const lumAmt = clamp(Math.max(d.noiseLuminance ?? 0, (d.aiDenoise ?? 0) * 0.9), 0, 100) / 100;
    const colAmt = clamp(Math.max(d.noiseColor ?? 0, (d.aiDenoise ?? 0) * 0.8), 0, 100) / 100;
    for (let i = 0; i < out.length; i += 4) {
      if (!out[i + 3]) continue;
      const detailKeep = clamp(d.noiseDetail ?? 50, 0, 100) / 100;
      for (let c = 0; c < 3; c++) {
        const diff = out[i + c]! - blurred[i + c]!;
        const keep = Math.min(1, Math.abs(diff) / (12 + detailKeep * 60));
        out[i + c] = blurred[i + c]! + diff * (keep + (1 - keep) * (1 - lumAmt));
      }
      if (colAmt) {
        const lum = luma(out[i]!, out[i + 1]!, out[i + 2]!);
        const blurLum = luma(blurred[i]!, blurred[i + 1]!, blurred[i + 2]!);
        for (let c = 0; c < 3; c++)
          out[i + c] = out[i + c]! * (1 - colAmt) + (blurred[i + c]! + (lum - blurLum)) * colAmt;
      }
    }
  }
  if (d.sharpenAmount || d.rawEnhance) {
    const radius = clamp(d.sharpenRadius ?? 1, 0.5, 3);
    const blurred = blurRgb(out, w, h, Math.max(1, Math.round(radius)));
    const amt = clamp(Math.max(d.sharpenAmount ?? 0, d.rawEnhance ? 60 : 0), 0, 150) / 100;
    const masking = clamp(d.sharpenMasking ?? 0, 0, 100) / 100;
    for (let i = 0; i < out.length; i += 4) {
      if (!out[i + 3]) continue;
      const edge = Math.abs(
        luma(out[i]!, out[i + 1]!, out[i + 2]!) -
          luma(blurred[i]!, blurred[i + 1]!, blurred[i + 2]!),
      );
      const weight = masking ? clamp(edge / (masking * 64), 0, 1) : 1;
      const detail = 0.5 + clamp(d.sharpenDetail ?? 25, 0, 100) / 100;
      for (let c = 0; c < 3; c++)
        out[i + c] = out[i + c]! + (out[i + c]! - blurred[i + c]!) * amt * detail * weight;
    }
  }
  const fx = s.effects ?? {};
  const lensVignette =
    s.optics?.enableLensProfile && s.optics.lensProfile
      ? (LENS_PROFILES.find((profile) => profile.id === s.optics!.lensProfile)?.vignette ?? 0)
      : 0;
  const opticsVignette =
    clamp(Math.max(s.optics?.vignetteCorrection ?? 0, lensVignette), 0, 100) / 100;
  if (fx.vignetteAmount || opticsVignette) {
    const amt = s100(fx.vignetteAmount);
    const midpoint = clamp(fx.vignetteMidpoint ?? 50, 0, 100) / 100;
    const feather = clamp(fx.vignetteFeather ?? 50, 0, 100) / 100;
    const roundness = s100(fx.vignetteRoundness);
    const highlightProtect = clamp(fx.vignetteHighlights ?? 0, 0, 100) / 100;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (!out[i + 3]) continue;
        const nx = (x / w - 0.5) * 2;
        const ny = (y / h - 0.5) * 2;
        const dist =
          roundness >= 0
            ? Math.sqrt(nx * nx + ny * ny) / Math.SQRT2
            : Math.max(Math.abs(nx), Math.abs(ny));
        const t = clamp((dist - midpoint * 0.7) / Math.max(0.05, feather), 0, 1);
        const lum = luma(out[i]!, out[i + 1]!, out[i + 2]!) / 255;
        const factor =
          1 + amt * t * t * (1 - highlightProtect * lum * lum) + opticsVignette * t * t * 0.6;
        out[i] = out[i]! * factor;
        out[i + 1] = out[i + 1]! * factor;
        out[i + 2] = out[i + 2]! * factor;
      }
  }
  if (fx.grainAmount) {
    const rand = rng(s.seed ?? 7);
    const amt = clamp(fx.grainAmount, 0, 100) / 100;
    const size = 1 + Math.round(clamp(fx.grainSize ?? 25, 0, 100) / 25);
    const roughness = 0.5 + clamp(fx.grainRoughness ?? 50, 0, 100) / 100;
    const grain = new Float32Array(Math.ceil(w / size) * Math.ceil(h / size));
    for (let i = 0; i < grain.length; i++) grain[i] = (rand() - 0.5) * 2;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (!out[i + 3]) continue;
        const lum = luma(out[i]!, out[i + 1]!, out[i + 2]!) / 255;
        const n =
          grain[Math.floor(y / size) * Math.ceil(w / size) + Math.floor(x / size)]! *
          amt *
          42 *
          roughness *
          (1 - Math.abs(lum - 0.5));
        out[i] = out[i]! + n;
        out[i + 1] = out[i + 1]! + n;
        out[i + 2] = out[i + 2]! + n;
      }
  }
  return out;
}

/** Per-pixel mask alpha 0..1 for one local-adjustment mask. */
export function rawMaskAlpha(mask: RawMask, src: Float32Array, w: number, h: number): Float32Array {
  const alpha = new Float32Array(w * h);
  const aiKinds = ['subject', 'sky', 'background', 'people', 'objects'] as const;
  let aiAlpha: Float32Array | null = null;
  if ((aiKinds as readonly string[]).includes(mask.kind)) {
    const bytes = Buffer.alloc(src.length);
    for (let i = 0; i < src.length; i++) bytes[i] = clamp255(src[i]!);
    aiAlpha = segmentMask(
      bytes,
      w,
      h,
      mask.kind === 'objects'
        ? 'object'
        : (mask.kind as Exclude<(typeof aiKinds)[number], 'objects'>),
      { x: mask.x0 ?? w / 2, y: mask.y0 ?? h / 2 },
    );
  }
  // Estimated depth: nearer = lower in frame + darker blurred luminance.
  let depth: Float32Array | null = null;
  if (mask.kind === 'depth-range') {
    const blurred = blurRgb(src, w, h, Math.max(2, Math.round(Math.min(w, h) / 32)));
    depth = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        depth[y * w + x] =
          (y / Math.max(1, h - 1)) * 60 +
          (1 - luma(blurred[i]!, blurred[i + 1]!, blurred[i + 2]!) / 255) * 40;
      }
  }
  const feather = clamp(mask.feather ?? 50, 0, 100) / 100;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      let a = 0;
      if (mask.kind === 'linear') {
        const x0 = mask.x0 ?? 0;
        const y0 = mask.y0 ?? 0;
        const dx = (mask.x1 ?? w) - x0;
        const dy = (mask.y1 ?? h) - y0;
        const len2 = dx * dx + dy * dy || 1;
        const t = ((x - x0) * dx + (y - y0) * dy) / len2;
        a = clamp(0.5 + (t - 0.5) / Math.max(0.02, feather), 0, 1);
      } else if (mask.kind === 'radial') {
        const cx = mask.x0 ?? w / 2;
        const cy = mask.y0 ?? h / 2;
        const rx = Math.max(1, mask.radiusX ?? w / 4);
        const ry = Math.max(1, mask.radiusY ?? h / 4);
        const rot = ((mask.rotation ?? 0) * Math.PI) / 180;
        const dx = x - cx;
        const dy = y - cy;
        const lx = dx * Math.cos(rot) + dy * Math.sin(rot);
        const ly = -dx * Math.sin(rot) + dy * Math.cos(rot);
        const dist = Math.sqrt((lx / rx) ** 2 + (ly / ry) ** 2);
        a = clamp((1 - dist) / Math.max(0.02, feather) + 0.5, 0, 1);
      } else if (mask.kind === 'brush') {
        for (const stroke of mask.strokes ?? []) {
          const flow = clamp(stroke.flow ?? 1, 0, 1);
          for (const pt of stroke.points) {
            const dist = Math.hypot(x - pt.x, y - pt.y);
            const soft = clamp(1 - dist / Math.max(1, stroke.radius), 0, 1);
            a = Math.max(a, soft ** (1 - feather * 0.8) * flow);
          }
        }
      } else if (mask.kind === 'color-range' && mask.color) {
        const dist =
          Math.hypot(
            src[i]! - mask.color.r,
            src[i + 1]! - mask.color.g,
            src[i + 2]! - mask.color.b,
          ) / 441;
        a = clamp(1 - dist / Math.max(0.02, clamp(mask.range ?? 30, 1, 100) / 100), 0, 1);
      } else if (aiAlpha) {
        a = aiAlpha[p]!;
      } else if (mask.kind === 'depth-range' && depth) {
        const centre = mask.luminance ?? 50;
        const band = Math.max(2, clamp(mask.range ?? 30, 1, 100));
        a = clamp(1 - Math.abs(depth[p]! - centre) / band, 0, 1);
      } else if (mask.kind === 'luminance-range') {
        const lum = (luma(src[i]!, src[i + 1]!, src[i + 2]!) / 255) * 100;
        const centre = mask.luminance ?? 50;
        const band = Math.max(2, clamp(mask.range ?? 30, 1, 100));
        a = clamp(1 - Math.abs(lum - centre) / band, 0, 1);
      }
      alpha[p] = mask.invert ? 1 - a : a;
    }
  return alpha;
}

/** Heal panel: remove/heal fill from the ring around the spot (heal keeps
 * spot luminance texture), clone copies from the source offset. */
export function applyHealSpots(out: Float32Array, w: number, h: number, s: RawSettings) {
  for (const spot of s.healSpots ?? []) {
    const radius = clamp(spot.radius, 1, Math.max(w, h));
    const opacity = clamp(spot.opacity ?? 1, 0, 1);
    const mode = spot.mode ?? 'heal';
    // Ring sample just outside the spot.
    let ring = [0, 0, 0];
    let ringCount = 0;
    for (let a = 0; a < 64; a++) {
      const x = Math.round(spot.x + Math.cos((a / 64) * Math.PI * 2) * radius * 1.25);
      const y = Math.round(spot.y + Math.sin((a / 64) * Math.PI * 2) * radius * 1.25);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 4;
      ring = [ring[0]! + out[i]!, ring[1]! + out[i + 1]!, ring[2]! + out[i + 2]!];
      ringCount++;
    }
    if (ringCount) ring = ring.map((v) => v / ringCount);
    const srcDx = (spot.sourceX ?? spot.x + radius * 2) - spot.x;
    const srcDy = (spot.sourceY ?? spot.y) - spot.y;
    for (
      let y = Math.max(0, Math.floor(spot.y - radius));
      y <= Math.min(h - 1, spot.y + radius);
      y++
    )
      for (
        let x = Math.max(0, Math.floor(spot.x - radius));
        x <= Math.min(w - 1, spot.x + radius);
        x++
      ) {
        const dist = Math.hypot(x - spot.x, y - spot.y);
        if (dist > radius) continue;
        const i = (y * w + x) * 4;
        const falloff = clamp(1 - dist / radius, 0, 1) ** 0.5;
        const a = opacity * (0.35 + 0.65 * falloff);
        for (let c = 0; c < 3; c++) {
          let fill = ring[c]!;
          if (mode === 'clone') {
            const sx = clamp(Math.round(x + srcDx), 0, w - 1);
            const sy = clamp(Math.round(y + srcDy), 0, h - 1);
            fill = out[(sy * w + sx) * 4 + c]!;
          } else if (mode === 'heal') {
            const texture = out[i + c]! - luma(out[i]!, out[i + 1]!, out[i + 2]!);
            fill = ring[c]! + texture * 0.35;
          }
          out[i + c] = out[i + c]! * (1 - a) + fill * a;
        }
      }
  }
}

/** Red-eye: desaturate the red channel toward the green/blue mean. */
export function applyRedEyeSpots(out: Float32Array, w: number, h: number, s: RawSettings) {
  for (const spot of s.redEyeSpots ?? []) {
    const radius = clamp(spot.radius, 1, Math.max(w, h));
    for (
      let y = Math.max(0, Math.floor(spot.y - radius));
      y <= Math.min(h - 1, spot.y + radius);
      y++
    )
      for (
        let x = Math.max(0, Math.floor(spot.x - radius));
        x <= Math.min(w - 1, spot.x + radius);
        x++
      ) {
        if (Math.hypot(x - spot.x, y - spot.y) > radius) continue;
        const i = (y * w + x) * 4;
        const mean = (out[i + 1]! + out[i + 2]!) / 2;
        if (out[i]! > mean) out[i] = mean + (out[i]! - mean) * 0.15;
      }
  }
}

/** Full develop: warp -> tone -> finish -> local masks (add/subtract/intersect). */
export function developRaw(
  data: Buffer,
  w: number,
  h: number,
  settings: RawSettings,
  masks: RawMask[] = [],
): Buffer {
  const src = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) src[i] = data[i]!;
  const straighten = settings.crop?.straighten;
  const effective = straighten
    ? {
        ...settings,
        geometry: { ...settings.geometry, rotate: (settings.geometry?.rotate ?? 0) + straighten },
      }
    : settings;
  const warped = warpGeometry(src, w, h, effective);
  const out = finishPipeline(tonePipeline(warped, effective), w, h, effective);
  for (const mask of masks) {
    const alpha = rawMaskAlpha(mask, warped, w, h);
    const variant = finishPipeline(
      tonePipeline(warped, { ...effective, ...mask.settings }),
      w,
      h,
      mask.settings,
    );
    const mode = mask.mode ?? 'add';
    for (let p = 0, i = 0; p < w * h; p++, i += 4) {
      let a = alpha[p]!;
      if (mode === 'subtract') a = 1 - a;
      if (mode === 'intersect') a = a * a;
      if (a <= 0) continue;
      for (let c = 0; c < 3; c++) out[i + c] = out[i + c]! * (1 - a) + variant[i + c]! * a;
    }
  }
  applyHealSpots(out, w, h, settings);
  applyRedEyeSpots(out, w, h, settings);
  const result = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    result[i] = clamp255(out[i]!);
    result[i + 1] = clamp255(out[i + 1]!);
    result[i + 2] = clamp255(out[i + 2]!);
    result[i + 3] = clamp255(out[i + 3]!);
  }
  return result;
}

export async function decodeLayer(
  layer: ImageLayer,
): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
export async function encodePng(data: Buffer, w: number, h: number): Promise<string> {
  return (
    await sharp(data, { raw: { width: w, height: h, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}

/** Develop a layer non-destructively: source PNG + settings kept on layer. */
export async function developLayer(
  _doc: ImageDocument,
  layer: ImageLayer,
  settings: RawSettings,
  masks: RawMask[] = [],
): Promise<ImageLayer> {
  const source = layer.rawSourcePngBase64 ?? layer.pngBase64;
  const floatSource =
    layer.rawFloatSource && layer.floatTiffBase64
      ? floatTiffPixels(Buffer.from(layer.floatTiffBase64, 'base64'))
      : null;
  if (layer.rawFloatSource && !floatSource)
    throw new Error(
      'Camera Raw float source is missing or unreadable — refusing to develop ' +
        'from the clamped preview instead.',
    );
  const { data, width, height } = floatSource
    ? { data: Buffer.alloc(0), width: floatSource.width, height: floatSource.height }
    : await decodeLayer({ ...layer, pngBase64: source });
  let developed = floatSource
    ? developFloatRadiance(floatSource.rgba, width, height, settings, masks)
    : developRaw(data, width, height, settings, masks);
  let outWidth = width;
  let outHeight = height;
  if (settings.crop) {
    const cx = clamp(Math.round((settings.crop.x ?? 0) * width), 0, width - 1);
    const cy = clamp(Math.round((settings.crop.y ?? 0) * height), 0, height - 1);
    outWidth = clamp(Math.round((settings.crop.width ?? 1) * width), 1, width - cx);
    outHeight = clamp(Math.round((settings.crop.height ?? 1) * height), 1, height - cy);
    const cropped = Buffer.alloc(outWidth * outHeight * 4);
    for (let y = 0; y < outHeight; y++)
      for (let x = 0; x < outWidth; x++) {
        const sx = settings.crop.flipHorizontal ? cx + outWidth - 1 - x : cx + x;
        const sy = settings.crop.flipVertical ? cy + outHeight - 1 - y : cy + y;
        developed.copy(
          cropped,
          (y * outWidth + x) * 4,
          (sy * width + sx) * 4,
          (sy * width + sx) * 4 + 4,
        );
      }
    developed = cropped;
  }
  return {
    ...layer,
    kind: layer.kind === 'smart' ? 'smart' : 'raster',
    rawSourcePngBase64: source,
    rawSettings: settings,
    rawMasks: masks,
    pngBase64: await encodePng(developed, outWidth, outHeight),
  };
}
