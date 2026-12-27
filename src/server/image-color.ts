import { PDFDocument, rgb as pdfRgb } from 'pdf-lib';
import sharp from 'sharp';
import { omitUndefined } from '../lib/omit-undefined';
import {
  adjustLayer,
  compositeRaw,
  type ImageDocument,
  type ImageLayer,
  resizeImage,
} from './image-core';
import { applyFilterToLayer, type FilterId, type FilterParams } from './image-filters';

/**
 * Image slice 5: colour + print (docs/plans/photoshop-editor.md §8 slice 5).
 * Colour modes, working-space assign/convert, soft proof + gamut warning,
 * histogram, CMYK separations + ink limits, Save for Web, print PDF with
 * marks, and recorded-action / batch execution. All server-side, no new
 * dependencies (sharp + pdf-lib already in the stack).
 *
 * Honest scope: the document backing store stays RGBA8 layer PNGs. A mode
 * conversion therefore converts the pixels (flattened by default, exactly
 * like Photoshop forces for Bitmap/Indexed/Duotone) and records the mode,
 * palette and inks on the document; CMYK/Lab pixels are stored as their
 * RGB preview round-trip. Working-space conversion is a real primaries /
 * white-point / gamma matrix conversion through CIE XYZ (Bradford adapted)
 * for the built-in RGB spaces — it is not a binary ICC profile engine, so
 * arbitrary .icc files and true CMYK ICC separation remain later work.
 */

export type ColorMode =
  'rgb' | 'grayscale' | 'cmyk' | 'lab' | 'indexed' | 'duotone' | 'bitmap' | 'multichannel';
export type BitDepth = 8 | 16 | 32;
export type WorkingProfile = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';
export type RenderingIntent = 'perceptual' | 'relative' | 'saturation' | 'absolute';
export interface DuotoneInk {
  color: { r: number; g: number; b: number };
  /** Curve exponent: >1 holds the ink back in highlights. */
  gamma?: number | undefined;
}
export interface ProofSetup {
  simulate: 'cmyk' | WorkingProfile;
  intent: RenderingIntent;
  simulatePaper: boolean;
  simulateBlackInk: boolean;
  gamutWarning: boolean;
}

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** RGB (0..255) -> CMYK (0..1 each) with grey-component replacement + total ink limit. */
export function rgbToCmyk(
  r: number,
  g: number,
  b: number,
  gcr = 1,
  inkLimit = 3,
): [number, number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const k = (1 - Math.max(rn, gn, bn)) * gcr;
  const denom = 1 - k || 1;
  let c = (1 - rn - k) / denom;
  let m = (1 - gn - k) / denom;
  let y = (1 - bn - k) / denom;
  const total = c + m + y + k;
  if (total > inkLimit && total > k) {
    const scale = Math.max(0, (inkLimit - k) / (total - k));
    c *= scale;
    m *= scale;
    y *= scale;
  }
  return [c, m, y, k];
}
export function cmykToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  return [
    clamp255(255 * (1 - c) * (1 - k)),
    clamp255(255 * (1 - m) * (1 - k)),
    clamp255(255 * (1 - y) * (1 - k)),
  ];
}

const srgbToLinear = (v: number) => {
  const n = v / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
};
const linearToSrgb = (n: number) =>
  clamp255(255 * (n <= 0.0031308 ? n * 12.92 : 1.055 * Math.max(0, n) ** (1 / 2.4) - 0.055));
const D65: [number, number, number] = [0.95047, 1, 1.08883];
const labF = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const labFInv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (116 * t - 16) / 903.3);

/** RGB -> CIE L*a*b* (D65). L 0..100, a/b roughly -128..127. */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const [rl, gl, bl] = [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
  const x = (0.4124 * rl + 0.3576 * gl + 0.1805 * bl) / D65[0];
  const y = 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
  const z = (0.0193 * rl + 0.1192 * gl + 0.9505 * bl) / D65[2];
  const [fx, fy, fz] = [labF(x), labF(y), labF(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export function labToRgb(l: number, a: number, b: number): [number, number, number] {
  const fy = (l + 16) / 116;
  const x = D65[0] * labFInv(fy + a / 500);
  const y = l > 903.3 * 0.008856 ? fy ** 3 : l / 903.3;
  const z = D65[2] * labFInv(fy - b / 200);
  return [
    linearToSrgb(3.2406 * x - 1.5372 * y - 0.4986 * z),
    linearToSrgb(-0.9689 * x + 1.8758 * y + 0.0415 * z),
    linearToSrgb(0.0557 * x - 0.204 * y + 1.057 * z),
  ];
}
export function rgbToHsb(r: number, g: number, b: number): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : (d / max) * 100, max * 100];
}

/** Full colour readout for one pixel in every mode (Info panel / picker). */
export function colorReadout(r: number, g: number, b: number) {
  const [c, m, y, k] = rgbToCmyk(r, g, b);
  const [l, la, lb] = rgbToLab(r, g, b);
  const [h, s, br] = rgbToHsb(r, g, b);
  const hex = `#${[r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join('')}`;
  return {
    rgb: { r, g, b },
    hex,
    cmyk: { c: c * 100, m: m * 100, y: y * 100, k: k * 100 },
    lab: { l, a: la, b: lb },
    hsb: { h, s, b: br },
    grayscale: luminance(r, g, b) / 2.55,
  };
}

// --- Working spaces: primaries -> XYZ matrices, Bradford adaptation ---

interface Space {
  primaries: [number, number][]; // r,g,b xy
  white: [number, number];
  gamma: number | 'srgb';
}
const SPACES: Record<WorkingProfile, Space> = {
  srgb: {
    primaries: [
      [0.64, 0.33],
      [0.3, 0.6],
      [0.15, 0.06],
    ],
    white: [0.3127, 0.329],
    gamma: 'srgb',
  },
  'adobe-rgb': {
    primaries: [
      [0.64, 0.33],
      [0.21, 0.71],
      [0.15, 0.06],
    ],
    white: [0.3127, 0.329],
    gamma: 2.2,
  },
  'display-p3': {
    primaries: [
      [0.68, 0.32],
      [0.265, 0.69],
      [0.15, 0.06],
    ],
    white: [0.3127, 0.329],
    gamma: 'srgb',
  },
  prophoto: {
    primaries: [
      [0.7347, 0.2653],
      [0.1596, 0.8404],
      [0.0366, 0.0001],
    ],
    white: [0.3457, 0.3585], // D50
    gamma: 1.8,
  },
};
type Mat3 = [number[], number[], number[]];
const mulMat = (a: Mat3, b: Mat3): Mat3 =>
  a.map((row) =>
    [0, 1, 2].map((j) => row[0]! * b[0]![j]! + row[1]! * b[1]![j]! + row[2]! * b[2]![j]!),
  ) as Mat3;
const mulVec = (a: Mat3, v: number[]) =>
  a.map((row) => row[0]! * v[0]! + row[1]! * v[1]! + row[2]! * v[2]!);
function invMat(m: Mat3): Mat3 {
  const [[a, b, c], [d, e, f], [g, h, i]] = m as [number[], number[], number[]];
  const det = a! * (e! * i! - f! * h!) - b! * (d! * i! - f! * g!) + c! * (d! * h! - e! * g!);
  return [
    [(e! * i! - f! * h!) / det, (c! * h! - b! * i!) / det, (b! * f! - c! * e!) / det],
    [(f! * g! - d! * i!) / det, (a! * i! - c! * g!) / det, (c! * d! - a! * f!) / det],
    [(d! * h! - e! * g!) / det, (b! * g! - a! * h!) / det, (a! * e! - b! * d!) / det],
  ];
}
function rgbToXyzMatrix(space: Space): Mat3 {
  const cols = space.primaries.map(([x, y]) => [x / y, 1, (1 - x - y) / y]);
  const p: Mat3 = [
    [cols[0]![0]!, cols[1]![0]!, cols[2]![0]!],
    [1, 1, 1],
    [cols[0]![2]!, cols[1]![2]!, cols[2]![2]!],
  ];
  const [wx, wy] = space.white;
  const s = mulVec(invMat(p), [wx / wy, 1, (1 - wx - wy) / wy]);
  return p.map((row) => row.map((v, j) => v * s[j]!)) as Mat3;
}
const BRADFORD: Mat3 = [
  [0.8951, 0.2664, -0.1614],
  [-0.7502, 1.7135, 0.0367],
  [0.0389, -0.0685, 1.0296],
];
function adaptMatrix(fromWhite: [number, number], toWhite: [number, number]): Mat3 {
  if (fromWhite[0] === toWhite[0] && fromWhite[1] === toWhite[1])
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  const xyz = ([x, y]: [number, number]) => [x / y, 1, (1 - x - y) / y];
  const src = mulVec(BRADFORD, xyz(fromWhite));
  const dst = mulVec(BRADFORD, xyz(toWhite));
  const scale: Mat3 = [
    [dst[0]! / src[0]!, 0, 0],
    [0, dst[1]! / src[1]!, 0],
    [0, 0, dst[2]! / src[2]!],
  ];
  return mulMat(invMat(BRADFORD), mulMat(scale, BRADFORD));
}
const decode = (v: number, gamma: Space['gamma']) =>
  gamma === 'srgb' ? srgbToLinear(v) : (v / 255) ** gamma;
const encode = (n: number, gamma: Space['gamma']) =>
  gamma === 'srgb' ? linearToSrgb(n) : clamp255(255 * Math.max(0, n) ** (1 / gamma));

/** Convert one pixel between built-in RGB working spaces through XYZ. */
export function convertPixelProfile(
  r: number,
  g: number,
  b: number,
  from: WorkingProfile,
  to: WorkingProfile,
  intent: RenderingIntent = 'relative',
): [number, number, number] {
  if (from === to) return [r, g, b];
  const src = SPACES[from];
  const dst = SPACES[to];
  const linear = [decode(r, src.gamma), decode(g, src.gamma), decode(b, src.gamma)];
  let xyz = mulVec(rgbToXyzMatrix(src), linear);
  if (intent !== 'absolute') xyz = mulVec(adaptMatrix(src.white, dst.white), xyz);
  let out = mulVec(invMat(rgbToXyzMatrix(dst)), xyz);
  if (intent === 'saturation') {
    const mean = (out[0]! + out[1]! + out[2]!) / 3;
    out = out.map((v) => mean + (v - mean) * 1.15);
  }
  if (intent === 'perceptual')
    out = out.map((v) => (v < 0 ? v / (1 - v * 4) : v > 1 ? 1 - (1 - v) / (1 + (v - 1) * 4) : v));
  return [encode(out[0]!, dst.gamma), encode(out[1]!, dst.gamma), encode(out[2]!, dst.gamma)];
}

// --- Raw helpers ---

interface Raw {
  data: Buffer;
  width: number;
  height: number;
}
async function rawOfPng(base64: string): Promise<Raw> {
  const { data, info } = await sharp(Buffer.from(base64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
const pngBase64Of = async (raw: Raw) =>
  (
    await sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');

/** Median-cut adaptive palette over opaque pixels. */
export function adaptivePalette(
  data: Buffer,
  colors: number,
): { r: number; g: number; b: number }[] {
  type Px = [number, number, number];
  const pixels: Px[] = [];
  const step = Math.max(1, Math.floor(data.length / 4 / 20000));
  for (let p = 0; p < data.length / 4; p += step) {
    const i = p * 4;
    if (data[i + 3]! > 8) pixels.push([data[i]!, data[i + 1]!, data[i + 2]!]);
  }
  if (!pixels.length) return [{ r: 0, g: 0, b: 0 }];
  const boxes: Px[][] = [pixels];
  while (boxes.length < colors) {
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    boxes.forEach((box, bi) => {
      if (box.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let lo = 255;
        let hi = 0;
        for (const px of box) {
          lo = Math.min(lo, px[ch]!);
          hi = Math.max(hi, px[ch]!);
        }
        if (hi - lo > bestRange) {
          bestRange = hi - lo;
          best = bi;
          bestChannel = ch;
        }
      }
    });
    if (best < 0 || bestRange === 0) break;
    const box = boxes.splice(best, 1)[0]!.sort((a, b) => a[bestChannel]! - b[bestChannel]!);
    const mid = Math.floor(box.length / 2);
    boxes.push(box.slice(0, mid), box.slice(mid));
  }
  return boxes.map((box) => ({
    r: clamp255(box.reduce((s, p) => s + p[0], 0) / box.length),
    g: clamp255(box.reduce((s, p) => s + p[1], 0) / box.length),
    b: clamp255(box.reduce((s, p) => s + p[2], 0) / box.length),
  }));
}

export interface ModeOptions {
  colors?: number | undefined;
  dither?: 'none' | 'diffusion' | 'pattern' | undefined;
  method?: 'threshold' | 'diffusion' | 'pattern' | 'halftone' | undefined;
  threshold?: number | undefined;
  inks?: DuotoneInk[] | undefined;
  inkLimit?: number | undefined; // percent, e.g. 300
  matte?: { r: number; g: number; b: number } | undefined;
}

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Convert raw RGBA pixels to a colour mode's pixel representation. */
export function convertModeRaw(
  raw: Raw,
  mode: ColorMode,
  options: ModeOptions = {},
): { raw: Raw; palette?: { r: number; g: number; b: number }[] } {
  const { width, height } = raw;
  const data = Buffer.from(raw.data);
  const inks: DuotoneInk[] = options.inks?.length
    ? options.inks
    : [{ color: { r: 0, g: 0, b: 0 } }, { color: { r: 140, g: 90, b: 50 }, gamma: 1.6 }];
  let palette: { r: number; g: number; b: number }[] | undefined;
  if (mode === 'indexed') palette = adaptivePalette(data, Math.min(256, options.colors ?? 256));
  // Diffusion needs float error buffers.
  const work = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) work[i] = data[i]!;
  const diffuse = (x: number, y: number, er: number, eg: number, eb: number) => {
    const spread: [number, number, number][] = [
      [1, 0, 7 / 16],
      [-1, 1, 3 / 16],
      [0, 1, 5 / 16],
      [1, 1, 1 / 16],
    ];
    for (const [dx, dy, f] of spread) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const j = (ny * width + nx) * 4;
      work[j]! += er * f;
      work[j + 1]! += eg * f;
      work[j + 2]! += eb * f;
    }
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3]!;
      let [r, g, b] = [work[i]!, work[i + 1]!, work[i + 2]!];
      if (mode === 'grayscale' || mode === 'bitmap' || mode === 'duotone') {
        const lum = luminance(r, g, b);
        if (mode === 'grayscale') r = g = b = lum;
        else if (mode === 'bitmap') {
          const method = options.method ?? 'diffusion';
          let on: boolean;
          if (method === 'threshold') on = lum < (options.threshold ?? 128);
          else if (method === 'pattern') on = lum / 255 < 1 - (BAYER[y % 4]![x % 4]! + 0.5) / 16;
          else if (method === 'halftone') {
            const cell = 6;
            const cx = (x % cell) / cell - 0.5;
            const cy = (y % cell) / cell - 0.5;
            on = Math.hypot(cx, cy) < 0.5 * Math.sqrt(1 - lum / 255);
          } else on = lum < 128;
          const v = on ? 0 : 255;
          if (method === 'diffusion') diffuse(x, y, lum - v, lum - v, lum - v);
          r = g = b = v;
        } else {
          // Duotone: inks multiply over paper white by coverage curves.
          let [or, og, ob] = [255, 255, 255];
          for (const ink of inks) {
            const coverage = (1 - lum / 255) ** (ink.gamma ?? 1);
            or *= 1 - coverage * (1 - ink.color.r / 255);
            og *= 1 - coverage * (1 - ink.color.g / 255);
            ob *= 1 - coverage * (1 - ink.color.b / 255);
          }
          [r, g, b] = [or, og, ob];
        }
      } else if (mode === 'cmyk' || mode === 'multichannel') {
        [r, g, b] = cmykToRgb(...rgbToCmyk(r, g, b, 1, (options.inkLimit ?? 300) / 100));
      } else if (mode === 'lab') {
        [r, g, b] = labToRgb(...rgbToLab(clamp255(r), clamp255(g), clamp255(b)));
      } else if (mode === 'indexed' && palette) {
        if (a <= 8 && options.matte)
          [r, g, b] = [options.matte.r, options.matte.g, options.matte.b];
        let best = palette[0]!;
        let bestDist = Number.POSITIVE_INFINITY;
        for (const p of palette) {
          const d = (r - p.r) ** 2 + (g - p.g) ** 2 + (b - p.b) ** 2;
          if (d < bestDist) {
            bestDist = d;
            best = p;
          }
        }
        if (options.dither === 'diffusion') diffuse(x, y, r - best.r, g - best.g, b - best.b);
        else if (options.dither === 'pattern') {
          const t = ((BAYER[y % 4]![x % 4]! + 0.5) / 16 - 0.5) * 32;
          // Re-pick with the pattern offset applied for the next pixel row effect.
          work[i] = r + t;
        }
        [r, g, b] = [best.r, best.g, best.b];
      }
      data[i] = clamp255(r);
      data[i + 1] = clamp255(g);
      data[i + 2] = clamp255(b);
      data[i + 3] = mode === 'bitmap' || mode === 'indexed' ? (a <= 8 ? 0 : 255) : a;
    }
  return omitUndefined({ raw: { data, width, height }, palette });
}

const flatLayer = async (doc: ImageDocument, raw: Raw, name: string): Promise<ImageLayer> => ({
  id: crypto.randomUUID(),
  name,
  visible: true,
  opacity: 1,
  blendMode: 'normal',
  pngBase64: await pngBase64Of(raw),
});

/**
 * Convert the document's colour mode. Bitmap/Indexed/Duotone/Grayscale force
 * a flatten (Photoshop behaviour); RGB/CMYK/Lab keep layers unless flatten
 * is requested. Adjustment layers are discarded on flatten, kept otherwise.
 */
export async function convertColorMode(
  doc: ImageDocument,
  mode: ColorMode,
  options: ModeOptions & { flatten?: boolean | undefined } = {},
): Promise<ImageDocument> {
  const forceFlat = ['bitmap', 'indexed', 'duotone', 'grayscale'].includes(mode);
  const flatten = options.flatten ?? forceFlat;
  let palette: { r: number; g: number; b: number }[] | undefined;
  let layers: ImageLayer[];
  if (flatten) {
    const converted = convertModeRaw(await compositeRaw(doc), mode, options);
    palette = converted.palette;
    layers = [await flatLayer(doc, converted.raw, 'Background')];
  } else {
    layers = [];
    for (const layer of doc.layers) {
      if (layer.kind === 'adjustment' || layer.kind === 'fill') {
        layers.push(layer);
        continue;
      }
      const converted = convertModeRaw(await rawOfPng(layer.pngBase64), mode, options);
      palette = converted.palette ?? palette;
      layers.push({ ...layer, pngBase64: await pngBase64Of(converted.raw) });
    }
  }
  return omitUndefined({
    ...doc,
    layers,
    colorMode: mode,
    indexedPalette: mode === 'indexed' ? palette : undefined,
    duotoneInks: mode === 'duotone' ? (options.inks ?? doc.duotoneInks) : doc.duotoneInks,
    selection: null,
  });
}

/** Assign = reinterpret numbers under a new profile (no pixel change). */
export function assignProfile(doc: ImageDocument, profile: WorkingProfile): ImageDocument {
  return { ...doc, profile };
}

/** Convert = transform pixels so appearance is preserved in the new space. */
export async function convertToProfile(
  doc: ImageDocument,
  profile: WorkingProfile,
  intent: RenderingIntent = 'relative',
): Promise<ImageDocument> {
  const from = doc.profile ?? 'srgb';
  if (from === profile) return doc;
  const layers: ImageLayer[] = [];
  for (const layer of doc.layers) {
    const raw = await rawOfPng(layer.pngBase64);
    for (let i = 0; i < raw.data.length; i += 4) {
      const [r, g, b] = convertPixelProfile(
        raw.data[i]!,
        raw.data[i + 1]!,
        raw.data[i + 2]!,
        from,
        profile,
        intent,
      );
      raw.data[i] = r;
      raw.data[i + 1] = g;
      raw.data[i + 2] = b;
    }
    const fill = layer.fill
      ? {
          ...layer.fill,
          color: Object.fromEntries(
            ['r', 'g', 'b'].map((ch, j) => [
              ch,
              convertPixelProfile(
                layer.fill!.color.r,
                layer.fill!.color.g,
                layer.fill!.color.b,
                from,
                profile,
                intent,
              )[j],
            ]),
          ) as { r: number; g: number; b: number },
        }
      : layer.fill;
    layers.push(omitUndefined({ ...layer, fill, pngBase64: await pngBase64Of(raw) }));
  }
  return { ...doc, layers, profile };
}

/** Soft proof: simulate CMYK (or another working space) + gamut warning. */
export async function proofPreview(
  doc: ImageDocument,
  setup: ProofSetup,
): Promise<{ pngBase64: string; outOfGamutPct: number; maxInkPct: number; meanInkPct: number }> {
  const raw = await compositeRaw(doc);
  const out = Buffer.from(raw.data);
  let oog = 0;
  let inkSum = 0;
  let inkMax = 0;
  let counted = 0;
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    counted++;
    const [r, g, b] = [out[i]!, out[i + 1]!, out[i + 2]!];
    let [pr, pg, pb] = [r, g, b];
    if (setup.simulate === 'cmyk') {
      const cmyk = rgbToCmyk(r, g, b, 1, 3);
      const ink = (cmyk[0] + cmyk[1] + cmyk[2] + cmyk[3]) * 100;
      inkSum += ink;
      inkMax = Math.max(inkMax, ink);
      [pr, pg, pb] = cmykToRgb(...cmyk);
    } else {
      // Round-trip through the simulated space from the document space.
      const there = convertPixelProfile(
        r,
        g,
        b,
        doc.profile ?? 'srgb',
        setup.simulate,
        setup.intent,
      );
      [pr, pg, pb] = convertPixelProfile(
        ...there,
        setup.simulate,
        doc.profile ?? 'srgb',
        setup.intent,
      );
    }
    const delta = Math.max(Math.abs(pr - r), Math.abs(pg - g), Math.abs(pb - b));
    if (delta > 12) oog++;
    if (setup.simulatePaper) {
      pr = pr * 0.96 + 6;
      pg = pg * 0.95 + 4;
      pb = pb * 0.92;
    }
    if (setup.simulateBlackInk) {
      pr = 18 + pr * 0.93;
      pg = 18 + pg * 0.93;
      pb = 18 + pb * 0.93;
    }
    if (setup.gamutWarning && delta > 12) {
      const gray = clamp255(luminance(r, g, b));
      [pr, pg, pb] = [gray, gray, gray];
    }
    out[i] = clamp255(pr);
    out[i + 1] = clamp255(pg);
    out[i + 2] = clamp255(pb);
  }
  return {
    pngBase64: await pngBase64Of({ data: out, width: raw.width, height: raw.height }),
    outOfGamutPct: counted ? (oog / counted) * 100 : 0,
    maxInkPct: inkMax,
    meanInkPct: counted ? inkSum / counted : 0,
  };
}

/** Per-channel + luminance histogram with summary statistics. */
export async function histogram(doc: ImageDocument) {
  const raw = await compositeRaw(doc);
  const bins = {
    r: new Array<number>(256).fill(0),
    g: new Array<number>(256).fill(0),
    b: new Array<number>(256).fill(0),
    luminance: new Array<number>(256).fill(0),
  };
  let n = 0;
  let sum = 0;
  let sumSq = 0;
  let clippedShadow = 0;
  let clippedHighlight = 0;
  for (let i = 0; i < raw.data.length; i += 4) {
    if (!raw.data[i + 3]) continue;
    n++;
    bins.r[raw.data[i]!]!++;
    bins.g[raw.data[i + 1]!]!++;
    bins.b[raw.data[i + 2]!]!++;
    const lum = clamp255(luminance(raw.data[i]!, raw.data[i + 1]!, raw.data[i + 2]!));
    bins.luminance[lum]!++;
    sum += lum;
    sumSq += lum * lum;
    if (lum === 0) clippedShadow++;
    if (lum === 255) clippedHighlight++;
  }
  const mean = n ? sum / n : 0;
  let median = 0;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += bins.luminance[v]!;
    if (acc >= n / 2) {
      median = v;
      break;
    }
  }
  return {
    bins,
    pixels: n,
    mean,
    median,
    stddev: n ? Math.sqrt(Math.max(0, sumSq / n - mean * mean)) : 0,
    clippedShadowPct: n ? (clippedShadow / n) * 100 : 0,
    clippedHighlightPct: n ? (clippedHighlight / n) * 100 : 0,
  };
}

/** CMYK separation plates (ink shown black on white) + coverage/ink-limit stats. */
export async function separations(doc: ImageDocument, inkLimitPct = 300) {
  const raw = await compositeRaw(doc);
  const names = ['cyan', 'magenta', 'yellow', 'black'] as const;
  const plates = names.map(() => Buffer.alloc(raw.width * raw.height * 4, 255));
  const coverage = [0, 0, 0, 0];
  let overLimit = 0;
  let n = 0;
  let maxInk = 0;
  for (let p = 0, i = 0; i < raw.data.length; i += 4, p++) {
    const cmyk = rgbToCmyk(raw.data[i]!, raw.data[i + 1]!, raw.data[i + 2]!, 1, 4);
    const total = (cmyk[0] + cmyk[1] + cmyk[2] + cmyk[3]) * 100;
    if (raw.data[i + 3]) {
      n++;
      maxInk = Math.max(maxInk, total);
      if (total > inkLimitPct) overLimit++;
    }
    cmyk.forEach((v, ch) => {
      coverage[ch]! += v;
      const gray = clamp255(255 * (1 - v));
      plates[ch]![p * 4] = gray;
      plates[ch]![p * 4 + 1] = gray;
      plates[ch]![p * 4 + 2] = gray;
      plates[ch]![p * 4 + 3] = 255;
    });
  }
  const result = [];
  for (let ch = 0; ch < 4; ch++)
    result.push({
      channel: names[ch],
      coveragePct: n ? (coverage[ch]! / n) * 100 : 0,
      pngBase64: await pngBase64Of({ data: plates[ch]!, width: raw.width, height: raw.height }),
    });
  return {
    plates: result,
    maxInkPct: maxInk,
    overLimitPct: n ? (overLimit / n) * 100 : 0,
    inkLimitPct,
  };
}

export interface SaveForWebOptions {
  format: 'jpeg' | 'png' | 'gif' | 'webp';
  quality?: number | undefined;
  width?: number | undefined;
  colors?: number | undefined;
  matte?: { r: number; g: number; b: number } | undefined;
  convertToSrgb?: boolean | undefined;
}

/** Save for Web (legacy): optimised web export with size readout. */
export async function saveForWeb(
  doc: ImageDocument,
  options: SaveForWebOptions,
): Promise<{ buffer: Buffer; bytes: number; width: number; height: number }> {
  const source =
    options.convertToSrgb && (doc.profile ?? 'srgb') !== 'srgb'
      ? await convertToProfile(doc, 'srgb')
      : doc;
  const raw = await compositeRaw(source);
  let pipeline = sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  });
  let width = raw.width;
  let height = raw.height;
  if (options.width && options.width !== raw.width) {
    height = Math.max(1, Math.round((raw.height * options.width) / raw.width));
    width = options.width;
    pipeline = pipeline.resize(width, height);
  }
  const matte = options.matte ?? { r: 255, g: 255, b: 255 };
  const quality = options.quality ?? 80;
  let buffer: Buffer;
  if (options.format === 'jpeg')
    buffer = await pipeline
      .flatten({ background: matte })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
  else if (options.format === 'webp') buffer = await pipeline.webp({ quality }).toBuffer();
  else if (options.format === 'gif')
    buffer = await pipeline.gif({ colours: Math.min(256, options.colors ?? 256) }).toBuffer();
  else
    buffer = await pipeline
      .png(
        options.colors
          ? { palette: true, colours: Math.min(256, options.colors), quality }
          : { compressionLevel: 9 },
      )
      .toBuffer();
  return { buffer, bytes: buffer.length, width, height };
}

/**
 * Print PDF: page sized from document resolution, optional crop +
 * registration marks, output-intent name recorded in metadata.
 * (Press validation / true PDF/X conformance is not claimed.)
 */
export async function exportPdf(
  doc: ImageDocument,
  options: {
    marks?: boolean | undefined;
    outputIntent?: string | undefined;
    quality?: number | undefined;
  } = {},
): Promise<Buffer> {
  const raw = await compositeRaw(doc);
  const jpeg = await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: options.quality ?? 92 })
    .toBuffer();
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(jpeg);
  const dpi = doc.resolution ?? 72;
  const wPt = (doc.width / dpi) * 72;
  const hPt = (doc.height / dpi) * 72;
  const bleed = options.marks ? 36 : 0;
  const page = pdf.addPage([wPt + bleed * 2, hPt + bleed * 2]);
  page.drawImage(image, { x: bleed, y: bleed, width: wPt, height: hPt });
  if (options.marks) {
    const ink = pdfRgb(0, 0, 0);
    const corners: [number, number][] = [
      [bleed, bleed],
      [bleed + wPt, bleed],
      [bleed, bleed + hPt],
      [bleed + wPt, bleed + hPt],
    ];
    for (const [cx, cy] of corners) {
      const sx = cx === bleed ? -1 : 1;
      const sy = cy === bleed ? -1 : 1;
      page.drawLine({
        start: { x: cx + sx * 6, y: cy },
        end: { x: cx + sx * 30, y: cy },
        thickness: 0.5,
        color: ink,
      });
      page.drawLine({
        start: { x: cx, y: cy + sy * 6 },
        end: { x: cx, y: cy + sy * 30 },
        thickness: 0.5,
        color: ink,
      });
    }
    // Registration marks centred on each edge.
    const regs: [number, number][] = [
      [bleed + wPt / 2, bleed - 18],
      [bleed + wPt / 2, bleed + hPt + 18],
      [bleed - 18, bleed + hPt / 2],
      [bleed + wPt + 18, bleed + hPt / 2],
    ];
    for (const [cx, cy] of regs) {
      page.drawCircle({ x: cx, y: cy, size: 7, borderWidth: 0.5, borderColor: ink });
      page.drawLine({
        start: { x: cx - 10, y: cy },
        end: { x: cx + 10, y: cy },
        thickness: 0.5,
        color: ink,
      });
      page.drawLine({
        start: { x: cx, y: cy - 10 },
        end: { x: cx, y: cy + 10 },
        thickness: 0.5,
        color: ink,
      });
    }
  }
  pdf.setTitle(doc.name);
  pdf.setProducer('Dockflow Image');
  pdf.setKeywords([
    `colorMode:${doc.colorMode ?? 'rgb'}`,
    `profile:${doc.profile ?? 'srgb'}`,
    `outputIntent:${options.outputIntent ?? 'generic-cmyk'}`,
  ]);
  return Buffer.from(await pdf.save());
}

// --- Actions / batch ---

export type ActionStep =
  | {
      kind: 'adjust';
      brightness?: number | undefined;
      contrast?: number | undefined;
      saturation?: number | undefined;
      hue?: number | undefined;
      invert?: boolean | undefined;
      grayscale?: boolean | undefined;
    }
  | { kind: 'filter'; filter: FilterId; params?: FilterParams | undefined }
  | { kind: 'resize'; width: number; height: number }
  | { kind: 'convertMode'; mode: ColorMode; colors?: number | undefined }
  | { kind: 'convertProfile'; profile: WorkingProfile; intent?: RenderingIntent | undefined }
  | { kind: 'flatten' };

/** Play a recorded action (ordered steps) against a document, server-side. */
export async function runAction(doc: ImageDocument, steps: ActionStep[]): Promise<ImageDocument> {
  let current = doc;
  for (const step of steps) {
    if (step.kind === 'adjust' || step.kind === 'filter') {
      const layers: ImageLayer[] = [];
      for (const layer of current.layers) {
        if (layer.kind === 'adjustment' || layer.kind === 'fill') {
          layers.push(layer);
          continue;
        }
        layers.push(
          step.kind === 'adjust'
            ? await adjustLayer(layer, current, step)
            : await applyFilterToLayer(layer, step.filter, step.params ?? {}),
        );
      }
      current = { ...current, layers };
    } else if (step.kind === 'resize') {
      current = await resizeImage(current, step.width, step.height);
    } else if (step.kind === 'convertMode') {
      current = await convertColorMode(current, step.mode, omitUndefined({ colors: step.colors }));
    } else if (step.kind === 'convertProfile') {
      current = await convertToProfile(current, step.profile, step.intent);
    } else if (step.kind === 'flatten') {
      const raw = await compositeRaw(current);
      current = { ...current, layers: [await flatLayer(current, raw, 'Background')] };
    }
  }
  return current;
}
