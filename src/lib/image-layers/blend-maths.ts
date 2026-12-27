/**
 * Image slice 31 (§46): pure RGBA blend/composite engine.
 * Straight alpha, float channels 0..1, row-major width*height*4.
 * Formulae match the server compositor (PDF blend modes).
 */

export type LayerBlendMode =
  | 'normal'
  | 'dissolve'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'behind'
  | 'clear';

export const LAYER_BLEND_MODES: LayerBlendMode[] = [
  'normal',
  'dissolve',
  'darken',
  'multiply',
  'color-burn',
  'linear-burn',
  'darker-color',
  'lighten',
  'screen',
  'color-dodge',
  'linear-dodge',
  'lighter-color',
  'overlay',
  'soft-light',
  'hard-light',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'difference',
  'exclusion',
  'subtract',
  'divide',
  'hue',
  'saturation',
  'color',
  'luminosity',
  'behind',
  'clear',
];

export interface RgbaImage {
  width: number;
  height: number;
  data: Float32Array;
}

export function makeRgba(
  width: number,
  height: number,
  fill: [number, number, number, number] = [0, 0, 0, 0],
): RgbaImage {
  const data = new Float32Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(fill, i);
  return { width, height, data };
}

export function cloneRgba(image: RgbaImage): RgbaImage {
  return { width: image.width, height: image.height, data: new Float32Array(image.data) };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function blendChannel(mode: LayerBlendMode, b: number, s: number): number {
  switch (mode) {
    case 'multiply':
      return b * s;
    case 'screen':
      return 1 - (1 - b) * (1 - s);
    case 'darken':
      return Math.min(b, s);
    case 'lighten':
      return Math.max(b, s);
    case 'color-burn':
      return s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / s);
    case 'linear-burn':
      return Math.max(0, b + s - 1);
    case 'color-dodge':
      return s >= 1 ? 1 : Math.min(1, b / (1 - s));
    case 'linear-dodge':
      return Math.min(1, b + s);
    case 'overlay':
      return b < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
    case 'soft-light': {
      const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
      return s <= 0.5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * (d - b);
    }
    case 'hard-light':
      return s < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
    case 'vivid-light':
      return s < 0.5
        ? blendChannel('color-burn', b, 2 * s)
        : blendChannel('color-dodge', b, 2 * s - 1);
    case 'linear-light':
      return s < 0.5
        ? blendChannel('linear-burn', b, 2 * s)
        : blendChannel('linear-dodge', b, 2 * s - 1);
    case 'pin-light':
      return s < 0.5 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 1);
    case 'hard-mix':
      return blendChannel('vivid-light', b, s) < 0.5 ? 0 : 1;
    case 'difference':
      return Math.abs(b - s);
    case 'exclusion':
      return b + s - 2 * b * s;
    case 'subtract':
      return Math.max(0, b - s);
    case 'divide':
      return s <= 0 ? 1 : Math.min(1, b / s);
    default:
      return s;
  }
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (!s) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    const tt = ((t % 1) + 1) % 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}

export function blendRgb(
  mode: LayerBlendMode,
  dst: [number, number, number],
  src: [number, number, number],
): [number, number, number] {
  if (mode === 'darker-color' || mode === 'lighter-color') {
    const lum = (c: [number, number, number]) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return (mode === 'darker-color') === lum(src) < lum(dst) ? src : dst;
  }
  if (mode === 'hue' || mode === 'saturation' || mode === 'color' || mode === 'luminosity') {
    const [dh, ds, dl] = rgbToHsl(...dst);
    const [sh, ss, sl] = rgbToHsl(...src);
    if (mode === 'hue') return hslToRgb(sh, ds, dl);
    if (mode === 'saturation') return hslToRgb(dh, ss, dl);
    if (mode === 'color') return hslToRgb(sh, ss, dl);
    return hslToRgb(dh, ds, sl);
  }
  return [
    blendChannel(mode, dst[0], src[0]),
    blendChannel(mode, dst[1], src[1]),
    blendChannel(mode, dst[2], src[2]),
  ];
}

export interface CompositeOptions {
  mode?: LayerBlendMode;
  /** Layer opacity: scales content + styles. */
  opacity?: number;
  /** Fill opacity: scales content only (styles modelled separately). */
  fillOpacity?: number;
  /** Per-pixel alpha multiplier (mask / clipping base alpha). */
  alphaMask?: Float32Array;
  /** Channels the blend writes into; excluded keep backdrop. */
  channels?: [boolean, boolean, boolean];
  /** Blend-if alpha factor per pixel, precomputed by blendIfFactor. */
  blendIf?: Float32Array;
}

/** Composite src over dst in place (dst mutated, also returned). */
export function compositeRgba(
  dst: RgbaImage,
  src: RgbaImage,
  options: CompositeOptions = {},
): RgbaImage {
  if (dst.width !== src.width || dst.height !== src.height)
    throw new Error('composite size mismatch');
  const mode = options.mode ?? 'normal';
  const opacity = clamp01(options.opacity ?? 1);
  const fill = clamp01(options.fillOpacity ?? 1);
  const channels = options.channels ?? [true, true, true];
  for (let i = 0, p = 0; i < dst.data.length; i += 4, p++) {
    let sa = src.data[i + 3]! * opacity * fill;
    if (options.alphaMask) sa *= clamp01(options.alphaMask[p]!);
    if (options.blendIf) sa *= clamp01(options.blendIf[p]!);
    if (mode === 'dissolve') {
      const hash = ((p * 2654435761) >>> 0) / 4294967296;
      sa = hash < sa ? 1 : 0;
    }
    if (sa <= 0) continue;
    const da = dst.data[i + 3]!;
    if (mode === 'clear') {
      dst.data[i + 3] = da * (1 - sa);
      continue;
    }
    if (mode === 'behind') {
      const outA = da + sa * (1 - da);
      if (outA <= 0) continue;
      for (let c = 0; c < 3; c++)
        dst.data[i + c] = (dst.data[i + c]! * da + src.data[i + c]! * sa * (1 - da)) / outA;
      dst.data[i + 3] = outA;
      continue;
    }
    const outA = sa + da * (1 - sa);
    const blended = blendRgb(
      mode,
      [dst.data[i]!, dst.data[i + 1]!, dst.data[i + 2]!],
      [src.data[i]!, src.data[i + 1]!, src.data[i + 2]!],
    );
    for (let c = 0; c < 3; c++) {
      if (!channels[c]) continue;
      // PDF blend compositing: blended colour weighted by both alphas.
      dst.data[i + c] = clamp01(
        (sa * (1 - da) * src.data[i + c]! +
          sa * da * blended[c]! +
          (1 - sa) * da * dst.data[i + c]!) /
          Math.max(outA, 1e-9),
      );
    }
    dst.data[i + 3] = outA;
  }
  return dst;
}

/** Alpha channel as a mask (for clipping / mask application). */
export function alphaMaskOf(image: RgbaImage): Float32Array {
  const mask = new Float32Array(image.width * image.height);
  for (let i = 0, p = 0; i < image.data.length; i += 4, p++) mask[p] = image.data[i + 3]!;
  return mask;
}

export interface BlendIfRange {
  /** Split-slider stops 0..1: fade in low..lowFeather, out highFeather..high. */
  low: number;
  lowFeather: number;
  highFeather: number;
  high: number;
}

function ramp(value: number, range: BlendIfRange): number {
  if (value <= range.low || value >= range.high) return 0;
  if (value < range.lowFeather)
    return (value - range.low) / Math.max(range.lowFeather - range.low, 1e-9);
  if (value > range.highFeather)
    return (range.high - value) / Math.max(range.high - range.highFeather, 1e-9);
  return 1;
}

const luminance = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * Blend-if alpha factor per pixel. `channel` picks luminance or one
 * channel; this-layer reads src, underlying reads dst.
 */
export function blendIfFactor(
  src: RgbaImage,
  dst: RgbaImage,
  thisLayer: BlendIfRange | null,
  underlying: BlendIfRange | null,
  channel: 'luminance' | 0 | 1 | 2 = 'luminance',
): Float32Array {
  const factor = new Float32Array(src.width * src.height).fill(1);
  const value = (image: RgbaImage, i: number) =>
    channel === 'luminance'
      ? luminance(image.data[i]!, image.data[i + 1]!, image.data[i + 2]!)
      : image.data[i + channel]!;
  for (let i = 0, p = 0; i < src.data.length; i += 4, p++) {
    if (thisLayer) factor[p]! *= ramp(value(src, i), thisLayer);
    if (underlying) factor[p]! *= ramp(value(dst, i), underlying);
  }
  return factor;
}

/** Knockout: erase backdrop alpha where the knockout layer covers. */
export function applyKnockout(backdrop: RgbaImage, knockout: RgbaImage, strength = 1): RgbaImage {
  for (let i = 0; i < backdrop.data.length; i += 4)
    backdrop.data[i + 3]! *= 1 - clamp01(knockout.data[i + 3]! * strength);
  return backdrop;
}

export function rgbaStats(image: RgbaImage) {
  let alphaSum = 0;
  let transparent = 0;
  let opaque = 0;
  const colour = [0, 0, 0];
  const pixels = image.width * image.height;
  for (let i = 0; i < image.data.length; i += 4) {
    const a = image.data[i + 3]!;
    alphaSum += a;
    if (a <= 0.001) transparent++;
    if (a >= 0.999) opaque++;
    for (let c = 0; c < 3; c++) colour[c]! += image.data[i + c]! * a;
  }
  return {
    pixels,
    coverage: pixels ? alphaSum / pixels : 0,
    transparentFraction: pixels ? transparent / pixels : 0,
    opaqueFraction: pixels ? opaque / pixels : 0,
    meanColour: colour.map((v) => (alphaSum > 0 ? v / alphaSum : 0)) as [number, number, number],
  };
}
