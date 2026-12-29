/** Part 2 of 3 — split from ../image-ai.ts; entry re-exports all parts. */
import { createHash } from 'node:crypto';
import type { GenerativeParams, ProvenanceRecord } from '@dockflow/server/image-ai-types';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument, type ImageLayer, selectionMask } from '../image-core';
import type { NeuralFilterId } from './part-01';
import {
  AI_MODELS,
  blurred,
  boxBlurMask,
  channelStats,
  clamp,
  fbm,
  luma,
  maskPng,
  pngOf,
  promptGuardrail,
  rawOf,
  rng,
  seedFromPrompt,
  segmentMask,
} from './part-01';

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
export let subjectCache: { key: Buffer; mask: Float32Array } | null = null;
export function segmentMaskCache(data: Buffer, w: number, h: number): Float32Array {
  if (subjectCache?.key === data) return subjectCache.mask;
  const mask = segmentMask(data, w, h, 'subject');
  subjectCache = { key: data, mask };
  return mask;
}

export const PROMPT_PALETTES: [RegExp, number[][]][] = [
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

export async function padLayerPng(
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
