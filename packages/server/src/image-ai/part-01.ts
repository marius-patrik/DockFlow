import sharp from 'sharp';
import { compositeRaw, type ImageDocument, type ImageLayer } from '../image-core';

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

export const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export function rng(seed: number) {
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
export const BLOCKED = /\b(child sexual|csam|non-consensual|deepfake porn)\b/i;
export function promptGuardrail(prompt: string): { allowed: boolean; reason?: string } {
  if (BLOCKED.test(prompt)) return { allowed: false, reason: 'Prompt refused by guardrail policy' };
  return { allowed: true };
}

export async function rawOf(pngBase64: string) {
  const { data, info } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), width: info.width, height: info.height };
}
export async function pngOf(data: Buffer, width: number, height: number) {
  return (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}
export async function blurred(data: Buffer, w: number, h: number, radius: number): Promise<Buffer> {
  if (radius <= 0) return Buffer.from(data);
  const { data: out } = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .blur(Math.max(0.3, radius))
    .raw()
    .toBuffer({ resolveWithObject: true });
  return Buffer.from(out);
}
export function boxBlurMask(
  mask: Float32Array,
  w: number,
  h: number,
  radius: number,
): Float32Array {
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
export function morphMask(mask: Float32Array, w: number, h: number, delta: number): Float32Array {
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
export async function maskPng(mask: Float32Array, w: number, h: number): Promise<string> {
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

export const SKY_PRESETS: Record<string, [number[], number[], number]> = {
  // preset: [top rgb, horizon rgb, cloud amount]
  blue: [[52, 120, 210], [190, 220, 245], 0.35],
  sunset: [[70, 60, 140], [250, 150, 80], 0.45],
  storm: [[55, 62, 78], [140, 150, 165], 0.8],
  dawn: [[110, 130, 190], [250, 205, 170], 0.3],
  night: [[8, 12, 38], [40, 55, 95], 0.15],
};
export function fbm(x: number, y: number, seed: number): number {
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
export function channelStats(data: Buffer): { mean: number[]; std: number[] } {
  const mean = [0, 0, 0];
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) mean[c]! += data[i + c]! / n;
  const std = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) std[c]! += (data[i + c]! - mean[c]!) ** 2 / n;
  return { mean, std: std.map((v) => Math.sqrt(v) || 1) };
}
