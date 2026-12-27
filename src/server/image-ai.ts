import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument, type ImageLayer, selectionMask } from './image-core';

/** Slice 8: AI — server-side segmentation, neural-filter equivalents,
 * generative fill/expand/remove/upscale, sky replacement, provenance.
 * No new dependencies: deterministic classical-CV + procedural synthesis
 * engines over the existing sharp stack (model registry below pins the
 * engine/version per operation for reproducibility). Hosted-model
 * generative quality (Firefly-class) remains a dependency decision for
 * Patrik; these engines are the local, offline, deterministic baseline
 * behind the same procedures, so swapping in a gateway/local ONNX model
 * later changes the engine, not the API. */

export interface AiModelInfo {
  id: string;
  version: string;
  kind: 'segmentation' | 'neural-filter' | 'generative' | 'upscale';
  status: 'ready';
  group: 'featured' | 'beta';
  description: string;
}
export const AI_MODELS: AiModelInfo[] = [
  {
    id: 'dockflow-segment',
    version: '1.0.0',
    kind: 'segmentation',
    status: 'ready',
    group: 'featured',
    description:
      'Border-model + saliency segmentation (subject/sky/background/people/landscape/object)',
  },
  {
    id: 'dockflow-neural',
    version: '1.0.0',
    kind: 'neural-filter',
    status: 'ready',
    group: 'featured',
    description:
      'Deterministic neural-filter equivalents (skin, denoise, colourize, depth blur, harmonize, style…)',
  },
  {
    id: 'dockflow-generative',
    version: '1.0.0',
    kind: 'generative',
    status: 'ready',
    group: 'beta',
    description: 'Prompt-seeded procedural synthesis for fill/expand/remove with variations',
  },
  {
    id: 'dockflow-upscale',
    version: '1.0.0',
    kind: 'upscale',
    status: 'ready',
    group: 'featured',
    description: 'Lanczos upscale + detail enhancement (2x/3x/4x)',
  },
];

import type { GenerativeParams, ProvenanceRecord } from './image-ai-types';

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function seedFromPrompt(prompt: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (const c of prompt) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const BLOCKED = /\b(child sexual|csam|non-consensual|deepfake porn)\b/i;
export function promptGuardrail(prompt: string): { allowed: boolean; reason?: string } {
  if (BLOCKED.test(prompt)) return { allowed: false, reason: 'Prompt refused by guardrail policy' };
  return { allowed: true };
}

async function rawOf(pngBase64: string) {
  const { data, info } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), width: info.width, height: info.height };
}
async function pngOf(data: Buffer, width: number, height: number) {
  return (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}
async function blurred(data: Buffer, w: number, h: number, radius: number): Promise<Buffer> {
  if (radius <= 0) return Buffer.from(data);
  const { data: out } = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .blur(Math.max(0.3, radius))
    .raw()
    .toBuffer({ resolveWithObject: true });
  return Buffer.from(out);
}
function boxBlurMask(mask: Float32Array, w: number, h: number, radius: number): Float32Array {
  if (radius <= 0) return mask;
  const tmp = new Float32Array(mask.length);
  const out = new Float32Array(mask.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= w) continue;
        sum += mask[y * w + xx]!;
        n++;
      }
      tmp[y * w + x] = sum / n;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        sum += tmp[yy * w + x]!;
        n++;
      }
      out[y * w + x] = sum / n;
    }
  return out;
}
function morphMask(mask: Float32Array, w: number, h: number, delta: number): Float32Array {
  let cur = mask;
  const steps = Math.abs(Math.round(delta));
  for (let s = 0; s < steps; s++) {
    const next = new Float32Array(cur.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = cur[y * w + x]!;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          v = delta > 0 ? Math.max(v, cur[yy * w + xx]!) : Math.min(v, cur[yy * w + xx]!);
        }
        next[y * w + x] = v;
      }
    cur = next;
  }
  return cur;
}

export type SegmentKind = 'subject' | 'sky' | 'background' | 'people' | 'landscape' | 'object';
/** Deterministic segmentation over RGBA pixels. Subject = distance from a
 * border-colour background model, centre-weighted; sky = bright/blue,
 * low-texture region connected to the top; people = skin-tone clusters;
 * landscape = sky + vegetation/earth; object = colour-connected region
 * around a point. Returns per-pixel alpha 0..1. */
export function segmentMask(
  data: Buffer,
  w: number,
  h: number,
  kind: SegmentKind,
  point?: { x: number; y: number },
  refine = 1,
): Float32Array {
  const n = w * h;
  const mask = new Float32Array(n);
  // Border background model (mean + spread of edge pixels).
  let br = 0,
    bg = 0,
    bb = 0,
    bn = 0;
  for (let x = 0; x < w; x++)
    for (const y of [0, h - 1]) {
      const i = (y * w + x) * 4;
      br += data[i]!;
      bg += data[i + 1]!;
      bb += data[i + 2]!;
      bn++;
    }
  for (let y = 0; y < h; y++)
    for (const x of [0, w - 1]) {
      const i = (y * w + x) * 4;
      br += data[i]!;
      bg += data[i + 1]!;
      bb += data[i + 2]!;
      bn++;
    }
  br /= bn;
  bg /= bn;
  bb /= bn;
  const isSkin = (r: number, g: number, b: number) =>
    r > 95 && g > 40 && b > 20 && r > g && r > b && r - b > 15 && Math.abs(r - g) > 15;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const r = data[i]!,
        g = data[i + 1]!,
        b = data[i + 2]!,
        a = data[i + 3]!;
      if (a < 8) continue;
      const distBg = Math.hypot(r - br, g - bg, b - bb) / 441;
      const centre = 1 - Math.min(1, Math.hypot(x / w - 0.5, y / h - 0.5) * 1.4);
      const skyScore =
        Math.max(0, (b - r) / 120) * 0.6 + Math.max(0, (luma(r, g, b) - 120) / 180) * 0.4;
      const topness = 1 - y / Math.max(1, h);
      switch (kind) {
        case 'subject':
          mask[p] = Math.max(0, Math.min(1, (distBg - 0.08) * 3.2)) * (0.55 + 0.45 * centre);
          break;
        case 'background':
          mask[p] = Math.max(0, Math.min(1, 1 - (distBg - 0.05) * 3.2));
          break;
        case 'sky':
          mask[p] = Math.max(0, Math.min(1, skyScore * (0.35 + 0.65 * topness) * 1.6 - 0.12));
          break;
        case 'people':
          mask[p] = isSkin(r, g, b) ? 0.95 : 0;
          break;
        case 'landscape': {
          const veg = g > r && g > b ? Math.min(1, (g - Math.max(r, b)) / 60 + 0.4) : 0;
          const earth = r > b && g > b && luma(r, g, b) < 170 ? 0.45 : 0;
          mask[p] = Math.max(Math.min(1, skyScore * topness * 1.5), veg, earth * (y / h));
          break;
        }
        case 'object':
          mask[p] = 0;
          break;
      }
    }
  if (kind === 'object') {
    const px = Math.max(0, Math.min(w - 1, Math.round(point?.x ?? w / 2)));
    const py = Math.max(0, Math.min(h - 1, Math.round(point?.y ?? h / 2)));
    const si = (py * w + px) * 4;
    const sr = data[si]!,
      sg = data[si + 1]!,
      sb = data[si + 2]!;
    const seen = new Uint8Array(n);
    const stack = [py * w + px];
    seen[stack[0]!] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      mask[p] = 1;
      const x = p % w;
      const y = Math.floor(p / w);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = yy * w + xx;
        if (seen[q]) continue;
        const i = q * 4;
        if (Math.hypot(data[i]! - sr, data[i + 1]! - sg, data[i + 2]! - sb) < 64) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
  }
  if (kind === 'people') {
    // Grow skin clusters slightly to include adjacent hair/clothing edges.
    const grown = morphMask(mask, w, h, 2);
    for (let p = 0; p < n; p++) mask[p] = Math.max(mask[p]!, grown[p]! * 0.55);
  }
  return boxBlurMask(mask, w, h, Math.max(0, Math.round(refine)));
}
export function maskCoverage(mask: Float32Array): number {
  let sum = 0;
  for (const v of mask) sum += v;
  return mask.length ? sum / mask.length : 0;
}
async function maskPng(mask: Float32Array, w: number, h: number): Promise<string> {
  const data = Buffer.alloc(w * h * 4);
  for (let p = 0; p < mask.length; p++) {
    const v = clamp(mask[p]! * 255);
    data[p * 4] = v;
    data[p * 4 + 1] = v;
    data[p * 4 + 2] = v;
    data[p * 4 + 3] = 255;
  }
  return pngOf(data, w, h);
}

export async function aiSelect(
  doc: ImageDocument,
  kind: SegmentKind,
  point?: { x: number; y: number },
  refine = 1,
): Promise<{ coverage: number }> {
  const comp = await compositeRaw(doc);
  const mask = segmentMask(comp.data, doc.width, doc.height, kind, point, refine);
  const alpha = Buffer.alloc(mask.length);
  for (let p = 0; p < mask.length; p++) alpha[p] = clamp(mask[p]! * 255);
  doc.selection = {
    kind: 'mask',
    x: 0,
    y: 0,
    width: doc.width,
    height: doc.height,
    maskAlphaBase64: alpha.toString('base64'),
  };
  return { coverage: maskCoverage(mask) };
}

export async function aiRemoveBackground(doc: ImageDocument, layer: ImageLayer): Promise<void> {
  const raw = await rawOf(layer.pngBase64);
  const mask = segmentMask(raw.data, raw.width, raw.height, 'subject');
  layer.maskPngBase64 = await maskPng(mask, raw.width, raw.height);
  layer.maskEnabled = true;
}

const SKY_PRESETS: Record<string, [number[], number[], number]> = {
  // preset: [top rgb, horizon rgb, cloud amount]
  blue: [[52, 120, 210], [190, 220, 245], 0.35],
  sunset: [[70, 60, 140], [250, 150, 80], 0.45],
  storm: [[55, 62, 78], [140, 150, 165], 0.8],
  dawn: [[110, 130, 190], [250, 205, 170], 0.3],
  night: [[8, 12, 38], [40, 55, 95], 0.15],
};
function fbm(x: number, y: number, seed: number): number {
  let v = 0;
  let amp = 0.55;
  let freq = 1;
  for (let o = 0; o < 4; o++) {
    const xi = Math.floor(x * freq);
    const yi = Math.floor(y * freq);
    const xf = x * freq - xi;
    const yf = y * freq - yi;
    const hash = (a: number, b: number) => {
      let hh = Math.imul(a ^ seed, 374761393) + Math.imul(b, 668265263);
      hh = Math.imul(hh ^ (hh >> 13), 1274126177);
      return ((hh ^ (hh >> 16)) >>> 0) / 4294967296;
    };
    const sx = xf * xf * (3 - 2 * xf);
    const sy = yf * yf * (3 - 2 * yf);
    const top = hash(xi, yi) * (1 - sx) + hash(xi + 1, yi) * sx;
    const bot = hash(xi, yi + 1) * (1 - sx) + hash(xi + 1, yi + 1) * sx;
    v += amp * (top * (1 - sy) + bot * sy);
    amp *= 0.5;
    freq *= 2.1;
  }
  return v;
}
export function skyPixels(w: number, h: number, preset: string, seed = 7): Buffer {
  const [top, horizon, clouds] = SKY_PRESETS[preset] ?? SKY_PRESETS.blue!;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = y / Math.max(1, h - 1);
      const i = (y * w + x) * 4;
      const cloud = Math.max(0, fbm(x / 46, y / 18, seed) - (1 - clouds)) * 2.2;
      for (let c = 0; c < 3; c++) {
        const base = top[c]! * (1 - t) + horizon[c]! * t;
        out[i + c] = clamp(base + cloud * (255 - base) * 0.85);
      }
      out[i + 3] = 255;
    }
  return out;
}
export async function aiSkyReplace(
  doc: ImageDocument,
  preset: string,
  foregroundLighting = 0.4,
  customSkyPngBase64?: string,
): Promise<ImageLayer> {
  const comp = await compositeRaw(doc);
  const skyMask = segmentMask(comp.data, doc.width, doc.height, 'sky');
  const sky = customSkyPngBase64
    ? (
        await sharp(Buffer.from(customSkyPngBase64, 'base64'))
          .resize(doc.width, doc.height, { fit: 'cover' })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true })
      ).data
    : skyPixels(doc.width, doc.height, preset);
  const out = Buffer.from(comp.data);
  const [top, horizon] = SKY_PRESETS[preset] ?? SKY_PRESETS.blue!;
  for (let p = 0; p < skyMask.length; p++) {
    const i = p * 4;
    const m = skyMask[p]!;
    for (let c = 0; c < 3; c++) {
      // Foreground lighting: tint non-sky pixels toward sky ambience.
      const ambience = (top[c]! + horizon[c]!) / 2;
      const lit =
        out[i + c]! * (1 - foregroundLighting * 0.25) + ambience * foregroundLighting * 0.25;
      out[i + c] = clamp(sky[i + c]! * m + lit * (1 - m));
    }
    out[i + 3] = 255;
  }
  return {
    id: crypto.randomUUID(),
    name: `Sky Replacement (${preset})`,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    pngBase64: await pngOf(out, doc.width, doc.height),
    maskPngBase64: await maskPng(skyMask, doc.width, doc.height),
    maskEnabled: true,
  };
}

export type NeuralFilterId =
  | 'skin-smoothing'
  | 'jpeg-artifacts'
  | 'photo-restoration'
  | 'colorize'
  | 'depth-blur'
  | 'harmonization'
  | 'landscape-mixer'
  | 'style-transfer'
  | 'makeup-transfer'
  | 'smart-portrait'
  | 'depth-haze'
  | 'colour-transfer'
  | 'denoise'
  | 'enhance-detail';
export const NEURAL_FILTERS: { id: NeuralFilterId; group: 'featured' | 'beta' }[] = [
  { id: 'skin-smoothing', group: 'featured' },
  { id: 'jpeg-artifacts', group: 'featured' },
  { id: 'denoise', group: 'featured' },
  { id: 'enhance-detail', group: 'featured' },
  { id: 'colorize', group: 'featured' },
  { id: 'depth-blur', group: 'featured' },
  { id: 'harmonization', group: 'beta' },
  { id: 'landscape-mixer', group: 'beta' },
  { id: 'style-transfer', group: 'beta' },
  { id: 'makeup-transfer', group: 'beta' },
  { id: 'smart-portrait', group: 'beta' },
  { id: 'depth-haze', group: 'beta' },
  { id: 'colour-transfer', group: 'beta' },
  { id: 'photo-restoration', group: 'beta' },
];
function channelStats(data: Buffer): { mean: number[]; std: number[] } {
  const mean = [0, 0, 0];
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) mean[c]! += data[i + c]! / n;
  const std = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) std[c]! += (data[i + c]! - mean[c]!) ** 2 / n;
  return { mean, std: std.map((v) => Math.sqrt(v) || 1) };
}
export async function neuralFilterRaw(
  data: Buffer,
  w: number,
  h: number,
  filter: NeuralFilterId,
  strength = 0.7,
  reference?: Buffer,
  preset = 'summer',
): Promise<Buffer> {
  const s = Math.max(0, Math.min(1, strength));
  const soft = await blurred(data, w, h, 2.2);
  const out = Buffer.from(data);
  const skin = segmentMask(data, w, h, 'people');
  const sky = segmentMask(data, w, h, 'sky');
  const refStats = reference ? channelStats(reference) : null;
  const ownStats = channelStats(data);
  const season: Record<string, number[]> = {
    spring: [0.95, 1.08, 0.92],
    summer: [1.05, 1.05, 0.9],
    autumn: [1.18, 0.92, 0.72],
    winter: [0.9, 0.98, 1.15],
    sunset: [1.2, 0.95, 0.78],
    night: [0.72, 0.8, 1.1],
  };
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!;
    const lum = luma(r, g, b);
    let nr = r,
      ng = g,
      nb = b;
    switch (filter) {
      case 'skin-smoothing':
        nr = r + (soft[i]! - r) * s * skin[p]!;
        ng = g + (soft[i + 1]! - g) * s * skin[p]!;
        nb = b + (soft[i + 2]! - b) * s * skin[p]!;
        break;
      case 'jpeg-artifacts':
      case 'denoise':
        nr = r + (soft[i]! - r) * s * 0.8;
        ng = g + (soft[i + 1]! - g) * s * 0.8;
        nb = b + (soft[i + 2]! - b) * s * 0.8;
        break;
      case 'enhance-detail':
        nr = r + (r - soft[i]!) * s * 1.6;
        ng = g + (g - soft[i + 1]!) * s * 1.6;
        nb = b + (b - soft[i + 2]!) * s * 1.6;
        break;
      case 'photo-restoration': {
        const restored = (v: number, sv: number) =>
          Math.max(0, Math.min(255, (v + (sv - v) * 0.45 - 128) * 1.18 + 132));
        nr = r + (restored(r, soft[i]!) - r) * s;
        ng = g + (restored(g, soft[i + 1]!) - g) * s;
        nb = b + (restored(b, soft[i + 2]!) - b) * s;
        break;
      }
      case 'colorize': {
        // Luminance -> warm-shadow / neutral-mid / cool-highlight palette,
        // skin-range luminance warmed further.
        const t = lum / 255;
        const cr = lum * (0.82 + 0.45 * t) + 18 * (1 - t);
        const cg = lum * (0.92 + 0.12 * t);
        const cb = lum * (1.12 - 0.35 * t) + 10 * t;
        nr = r + (cr - r) * s;
        ng = g + (cg - g) * s;
        nb = b + (cb - b) * s;
        break;
      }
      case 'depth-blur': {
        // Depth proxy: sky/far (top) blurs most, subject mask stays sharp.
        const depth = Math.max(sky[p]!, (1 - Math.floor(p / w) / h) * 0.55);
        const subject = segmentMaskCache(data, w, h)[p]!;
        const amt = s * depth * (1 - subject);
        nr = r + (soft[i]! - r) * amt;
        ng = g + (soft[i + 1]! - g) * amt;
        nb = b + (soft[i + 2]! - b) * amt;
        break;
      }
      case 'depth-haze': {
        const depth = Math.max(sky[p]!, (1 - Math.floor(p / w) / h) * 0.5);
        nr = r + (205 - r) * s * depth * 0.55;
        ng = g + (218 - g) * s * depth * 0.55;
        nb = b + (232 - b) * s * depth * 0.55;
        break;
      }
      case 'harmonization':
      case 'colour-transfer':
      case 'makeup-transfer': {
        if (refStats) {
          const vals = [r, g, b];
          const mapped = vals.map(
            (v, c) =>
              ((v - ownStats.mean[c]!) / ownStats.std[c]!) * refStats.std[c]! + refStats.mean[c]!,
          );
          const amt = filter === 'makeup-transfer' ? s * skin[p]! : s;
          nr = r + (mapped[0]! - r) * amt;
          ng = g + (mapped[1]! - g) * amt;
          nb = b + (mapped[2]! - b) * amt;
        }
        break;
      }
      case 'landscape-mixer': {
        const gains = season[preset] ?? season.summer!;
        nr = r + (r * gains[0]! - r) * s;
        ng = g + (g * gains[1]! - g) * s;
        nb = b + (b * gains[2]! - b) * s;
        break;
      }
      case 'style-transfer': {
        const q = (v: number) => Math.round(v / 42) * 42;
        const edge = Math.min(1, Math.abs(lum - luma(soft[i]!, soft[i + 1]!, soft[i + 2]!)) / 36);
        nr = r + (q(r) * (1 - edge * 0.7) - r) * s;
        ng = g + (q(g) * (1 - edge * 0.7) - g) * s;
        nb = b + (q(b) * (1 - edge * 0.7) - b) * s;
        break;
      }
      case 'smart-portrait': {
        const amt = s * skin[p]!;
        nr = r + (Math.min(255, r * 1.07 + 6) - r) * amt;
        ng = g + (Math.min(255, g * 1.03 + 3) - g) * amt;
        nb = b + (b * 0.96 - b) * amt;
        break;
      }
    }
    out[i] = clamp(nr);
    out[i + 1] = clamp(ng);
    out[i + 2] = clamp(nb);
  }
  return out;
}
let subjectCache: { key: Buffer; mask: Float32Array } | null = null;
function segmentMaskCache(data: Buffer, w: number, h: number): Float32Array {
  if (subjectCache?.key === data) return subjectCache.mask;
  const mask = segmentMask(data, w, h, 'subject');
  subjectCache = { key: data, mask };
  return mask;
}

const PROMPT_PALETTES: [RegExp, number[][]][] = [
  [
    /sky|cloud|sunset|dawn/,
    [
      [52, 120, 210],
      [190, 220, 245],
      [250, 200, 150],
    ],
  ],
  [
    /ocean|sea|water|beach|lake|river/,
    [
      [18, 90, 140],
      [50, 160, 190],
      [190, 230, 235],
    ],
  ],
  [
    /forest|grass|tree|garden|jungle/,
    [
      [28, 80, 40],
      [70, 140, 60],
      [170, 200, 110],
    ],
  ],
  [
    /fire|flame|lava|ember/,
    [
      [90, 20, 10],
      [220, 90, 20],
      [255, 200, 80],
    ],
  ],
  [
    /snow|ice|winter/,
    [
      [170, 195, 220],
      [225, 238, 250],
      [255, 255, 255],
    ],
  ],
  [
    /city|building|street|urban/,
    [
      [70, 76, 92],
      [130, 140, 160],
      [210, 200, 180],
    ],
  ],
  [
    /flower|rose|garden bloom|pink/,
    [
      [150, 60, 110],
      [225, 120, 170],
      [250, 210, 225],
    ],
  ],
  [
    /galaxy|space|star|nebula/,
    [
      [10, 12, 40],
      [80, 50, 140],
      [220, 200, 255],
    ],
  ],
  [
    /sand|desert|beach dune/,
    [
      [190, 155, 95],
      [225, 195, 140],
      [250, 235, 200],
    ],
  ],
  [
    /mountain|rock|stone/,
    [
      [80, 85, 95],
      [140, 145, 155],
      [225, 228, 232],
    ],
  ],
];
export function generativePixels(
  w: number,
  h: number,
  prompt: string,
  seed: number,
  reference?: Buffer,
): Buffer {
  const palette =
    PROMPT_PALETTES.find(([re]) => re.test(prompt.toLowerCase()))?.[1] ??
    (() => {
      const rand = rng(seed);
      return [0, 1, 2].map(() => [rand() * 200 + 30, rand() * 200 + 30, rand() * 200 + 30]);
    })();
  const out = Buffer.alloc(w * h * 4);
  const refStats = reference ? channelStats(reference) : null;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = fbm(x / 34, y / 34, seed);
      const detail = fbm(x / 7, y / 7, seed ^ 0x9e37);
      const t = Math.max(0, Math.min(1, n * 0.75 + detail * 0.35 + (y / h) * 0.18 - 0.08));
      const seg = t < 0.5 ? 0 : 1;
      const local = seg === 0 ? t * 2 : (t - 0.5) * 2;
      for (let c = 0; c < 3; c++) {
        let v = palette[seg]![c]! * (1 - local) + palette[seg + 1]![c]! * local;
        if (refStats) v = v * 0.72 + refStats.mean[c]! * 0.28;
        out[i + c] = clamp(v);
      }
      out[i + 3] = 255;
    }
  return out;
}

/** Generative fill/remove over the current selection (or whole layer when
 * no selection): synthesises prompt-seeded content, feather-blended at the
 * selection edge, as a generative layer carrying 3+ variations. */
export async function aiGenerativeFill(
  doc: ImageDocument,
  prompt: string,
  options: {
    seed?: number | undefined;
    variations?: number;
    referenceLayerId?: string | undefined;
    remove?: boolean | undefined;
  } = {},
): Promise<ImageLayer> {
  const guard = promptGuardrail(prompt);
  if (!guard.allowed) throw new Error(guard.reason);
  const comp = await compositeRaw(doc);
  const sel = selectionMask(doc);
  const baseSeed = options.seed ?? seedFromPrompt(prompt);
  const count = Math.max(1, Math.min(6, options.variations ?? 3));
  const reference = options.referenceLayerId
    ? (await rawOf(doc.layers.find((l) => l.id === options.referenceLayerId)?.pngBase64 ?? '')).data
    : undefined;
  const variations: GenerativeParams['variations'] = [];
  for (let v = 0; v < count; v++) {
    const seed = baseSeed + v * 7919;
    const synth = options.remove
      ? await blurred(comp.data, doc.width, doc.height, 6)
      : generativePixels(doc.width, doc.height, prompt, seed, reference);
    const out = Buffer.from(comp.data);
    const feathered = sel ? boxBlurMask(sel, doc.width, doc.height, 2) : null;
    for (let p = 0; p < doc.width * doc.height; p++) {
      const i = p * 4;
      const m = feathered ? feathered[p]! : 1;
      for (let c = 0; c < 3; c++) out[i + c] = clamp(synth[i + c]! * m + out[i + c]! * (1 - m));
      out[i + 3] = 255;
    }
    variations.push({ seed, pngBase64: await pngOf(out, doc.width, doc.height) });
  }
  return {
    id: crypto.randomUUID(),
    name: options.remove ? 'Generative Remove' : `Generative Fill: ${prompt.slice(0, 40)}`,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    kind: 'generative',
    pngBase64: variations[0]!.pngBase64,
    maskPngBase64: sel ? await maskPng(sel, doc.width, doc.height) : null,
    maskEnabled: true,
    generative: {
      prompt,
      seed: baseSeed,
      variationIndex: 0,
      variations,
      referenceLayerId: options.referenceLayerId,
    },
  };
}

async function padLayerPng(
  pngBase64: string,
  left: number,
  top: number,
  right: number,
  bottom: number,
): Promise<string> {
  const buf = await sharp(Buffer.from(pngBase64, 'base64'))
    .extend({ left, top, right, bottom, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  return buf.toString('base64');
}
/** Generative expand: grows the canvas, pads every layer, synthesises the
 * new border (mirrored edge colours + prompt synthesis feathered inward). */
export async function aiGenerativeExpand(
  doc: ImageDocument,
  prompt: string,
  expand: { left: number; top: number; right: number; bottom: number },
  seed?: number | undefined,
): Promise<ImageLayer> {
  const guard = promptGuardrail(prompt);
  if (!guard.allowed) throw new Error(guard.reason);
  const comp = await compositeRaw(doc);
  const newW = doc.width + expand.left + expand.right;
  const newH = doc.height + expand.top + expand.bottom;
  if (newW > 8192 || newH > 8192) throw new Error('Expanded canvas exceeds 8192px');
  const synth = generativePixels(newW, newH, prompt, seed ?? seedFromPrompt(prompt), comp.data);
  const out = Buffer.from(synth);
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++) {
      const si = (y * doc.width + x) * 4;
      const di = ((y + expand.top) * newW + x + expand.left) * 4;
      const edge = Math.min(x, y, doc.width - 1 - x, doc.height - 1 - y);
      const m = Math.max(0, Math.min(1, edge / 12));
      for (let c = 0; c < 4; c++)
        out[di + c] = clamp(
          comp.data[si + c]! * m +
            synth[di + c]! * (1 - m) * (c === 3 ? 0 : 1) +
            (c === 3 ? 255 * (1 - m) : 0),
        );
    }
  for (const layer of doc.layers) {
    layer.pngBase64 = await padLayerPng(
      layer.pngBase64,
      expand.left,
      expand.top,
      expand.right,
      expand.bottom,
    );
    if (layer.maskPngBase64)
      layer.maskPngBase64 = await padLayerPng(
        layer.maskPngBase64,
        expand.left,
        expand.top,
        expand.right,
        expand.bottom,
      );
    layer.visible = false;
  }
  doc.width = newW;
  doc.height = newH;
  doc.selection = null;
  const pngBase64 = await pngOf(out, newW, newH);
  return {
    id: crypto.randomUUID(),
    name: `Generative Expand: ${prompt.slice(0, 40)}`,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    kind: 'generative',
    pngBase64,
    generative: {
      prompt,
      seed: seed ?? seedFromPrompt(prompt),
      variationIndex: 0,
      variations: [{ seed: seed ?? seedFromPrompt(prompt), pngBase64 }],
    },
  };
}

export async function aiUpscale(doc: ImageDocument, factor: number, enhance = true): Promise<void> {
  const f = Math.max(1, Math.min(4, factor));
  const newW = Math.round(doc.width * f);
  const newH = Math.round(doc.height * f);
  if (newW > 8192 || newH > 8192) throw new Error('Upscaled canvas exceeds 8192px');
  const scalePng = async (pngBase64: string) => {
    let pipe = sharp(Buffer.from(pngBase64, 'base64')).resize(newW, newH, {
      kernel: sharp.kernel.lanczos3,
    });
    if (enhance) pipe = pipe.sharpen({ sigma: 1.1, m1: 0.6, m2: 2.2 });
    return (await pipe.png().toBuffer()).toString('base64');
  };
  for (const layer of doc.layers) {
    layer.pngBase64 = await scalePng(layer.pngBase64);
    if (layer.maskPngBase64) layer.maskPngBase64 = await scalePng(layer.maskPngBase64);
  }
  doc.width = newW;
  doc.height = newH;
  doc.selection = null;
}

export function recordProvenance(
  doc: ImageDocument,
  operation: string,
  modelId: string,
  extra: {
    prompt?: string | undefined;
    seed?: number | undefined;
    generated?: boolean | undefined;
  } = {},
): ProvenanceRecord {
  const model = AI_MODELS.find((m) => m.id === modelId) ?? AI_MODELS[0]!;
  const prev = doc.provenance?.at(-1)?.hash ?? 'dockflow-genesis';
  const record: ProvenanceRecord = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    operation,
    modelId: model.id,
    modelVersion: model.version,
    prompt: extra.prompt,
    seed: extra.seed,
    generated: extra.generated ?? false,
    hash: '',
  };
  record.hash = createHash('sha256')
    .update(prev + JSON.stringify({ ...record, hash: undefined }))
    .digest('hex');
  doc.provenance = [...(doc.provenance ?? []), record];
  if (extra.prompt) doc.aiPromptHistory = [...(doc.aiPromptHistory ?? []), extra.prompt].slice(-50);
  return record;
}
export function provenanceManifest(doc: ImageDocument) {
  return {
    format: 'dockflow-content-credentials/1',
    document: doc.name,
    width: doc.width,
    height: doc.height,
    generatedContent: (doc.provenance ?? []).some((r) => r.generated),
    records: doc.provenance ?? [],
  };
}
export function verifyProvenance(doc: ImageDocument): { valid: boolean; records: number } {
  let prev = 'dockflow-genesis';
  for (const record of doc.provenance ?? []) {
    const expected = createHash('sha256')
      .update(prev + JSON.stringify({ ...record, hash: undefined }))
      .digest('hex');
    if (expected !== record.hash) return { valid: false, records: doc.provenance?.length ?? 0 };
    prev = record.hash;
  }
  return { valid: true, records: doc.provenance?.length ?? 0 };
}
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** Embeds the provenance manifest as a PNG iTXt chunk (C2PA-style content
 * credentials carrier) and reads it back for verification. */
export function embedCredentials(png: Buffer, manifest: unknown): Buffer {
  const keyword = Buffer.from('dockflow:content-credentials', 'latin1');
  const text = Buffer.from(JSON.stringify(manifest), 'utf8');
  const data = Buffer.concat([keyword, Buffer.from([0, 0, 0, 0, 0]), text]);
  const type = Buffer.from('iTXt', 'ascii');
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  type.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(Buffer.concat([type, data])), 8 + data.length);
  // Insert before IEND (last 12 bytes).
  return Buffer.concat([png.subarray(0, png.length - 12), chunk, png.subarray(png.length - 12)]);
}
export function extractCredentials(png: Buffer): unknown | null {
  let offset = 8;
  while (offset + 12 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('ascii');
    if (type === 'iTXt') {
      const data = png.subarray(offset + 8, offset + 8 + length);
      const nul = data.indexOf(0);
      if (data.subarray(0, nul).toString('latin1') === 'dockflow:content-credentials') {
        // iTXt: keyword\0 compressionFlag compressionMethod language\0 translated\0 text
        let p = nul + 3;
        p = data.indexOf(0, p) + 1;
        p = data.indexOf(0, p) + 1;
        try {
          return JSON.parse(data.subarray(p).toString('utf8'));
        } catch {
          return null;
        }
      }
    }
    offset += 12 + length;
  }
  return null;
}
export { pngOf as aiPngOf, rawOf as aiRawOf };
