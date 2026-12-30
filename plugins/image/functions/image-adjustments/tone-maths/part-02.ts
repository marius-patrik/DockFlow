/** Part 2 of 2 — split from ../tone-maths.ts; entry re-exports all parts. */
import type { CurvePoint, HslShift, LevelsParams, Rgb, ShadowsHighlightsParams } from './part-01';
import {
  applyHslShift,
  autoLevelsEndpoints,
  brightnessContrastValue,
  CURVE_PRESETS,
  clamp01,
  clamp255,
  curveLut,
  exposureValue,
  hslToRgb,
  hueSaturation,
  invertRgb,
  levelsValue,
  luminance,
  mapRgb,
  rgbToHsl,
  vibrance,
} from './part-01';

/**
 * Amount/tone masks from the radius-blurred luminance when the
 * pipeline supplies it (`localLuminance`, blurred at
 * shadows/highlights radius), else the pixel's own luminance.
 * Colour correction re-saturates the lifted areas, midtone
 * contrast applies an S-curve, clips remap the endpoints.
 */
export function shadowsHighlights(rgb: Rgb, params: ShadowsHighlightsParams): Rgb {
  const t = (params.localLuminance ?? luminance(rgb)) / 255;
  const shadowTone = Math.max(0.01, (params.shadowsTone ?? 50) / 100);
  const highlightTone = Math.max(0.01, (params.highlightsTone ?? 50) / 100);
  const shadowMask = clamp01(1 - t / shadowTone);
  const highlightMask = clamp01(1 - (1 - t) / highlightTone);
  const lift = ((params.shadowsAmount ?? 0) / 100) * shadowMask;
  const pull = ((params.highlightsAmount ?? 0) / 100) * highlightMask;
  let out = mapRgb(rgb, (value) => {
    const lifted = value + lift * (255 - value) * 0.5;
    return clamp255(lifted - pull * lifted * 0.5);
  });
  const correction = (params.colourCorrection ?? 0) / 100;
  if (correction !== 0) {
    const hsl = rgbToHsl(out);
    out = hslToRgb({
      ...hsl,
      s: clamp01(hsl.s * (1 + correction * Math.max(shadowMask, highlightMask))),
    });
  }
  const midtone = params.midtoneContrast ?? 0;
  if (midtone !== 0) {
    out = mapRgb(out, (value) => brightnessContrastValue(value, 0, midtone * 0.5));
  }
  const blackClip = (params.blackClip ?? 0) / 100;
  const whiteClip = (params.whiteClip ?? 0) / 100;
  if (blackClip > 0 || whiteClip > 0) {
    out = mapRgb(out, (value) =>
      levelsValue(value, {
        inputBlack: blackClip * 255,
        inputWhite: 255 - whiteClip * 255,
      }),
    );
  }
  return out;
}

export type HdrToningMethod =
  'exposure-gamma' | 'highlight-compression' | 'equalize-histogram' | 'local-adaptation' | 'curve';

export function hdrToning(
  rgb: Rgb,
  method: HdrToningMethod,
  params: {
    exposure?: number;
    gamma?: number;
    radius?: number;
    strength?: number;
    detail?: number;
    shadow?: number;
    highlight?: number;
    vibrance?: number;
    saturation?: number;
    equalizeLut?: number[];
    /** Toning curve points (0..255) for the curve method. */
    curvePoints?: CurvePoint[];
    /** Radius-blurred luminance (0..255): local-adaptation base. */
    localLuminance?: number;
  } = {},
): Rgb {
  let out: Rgb;
  switch (method) {
    case 'exposure-gamma':
      out = mapRgb(rgb, (value) =>
        clamp255(exposureValue(value, params.exposure ?? 0, 0, params.gamma ?? 1)),
      );
      break;
    case 'highlight-compression':
      // Reinhard shoulder: highlights roll off instead of clipping.
      out = mapRgb(rgb, (value) => {
        const t = value / 255;
        const shoulder = t <= 0.5 ? t : 0.5 + 0.5 * (1 - Math.exp(-(t - 0.5) * 2));
        return clamp255(shoulder * 255);
      });
      break;
    case 'equalize-histogram': {
      const lut = params.equalizeLut ?? curveLut(CURVE_PRESETS.linear!);
      out = mapRgb(rgb, (value) => lut[Math.round(clamp255(value))] ?? value);
      break;
    }
    case 'curve': {
      const pts = [...(params.curvePoints ?? CURVE_PRESETS.linear!)].sort((a, b) => a.x - b.x);
      const gray = luminance(rgb);
      let target = gray;
      if (pts.length > 0 && gray <= pts[0]!.x) {
        const slope =
          pts.length > 1 && pts[1]!.x > pts[0]!.x
            ? (pts[1]!.y - pts[0]!.y) / (pts[1]!.x - pts[0]!.x)
            : 1;
        target = pts[0]!.y + (gray - pts[0]!.x) * slope;
      } else if (pts.length > 0 && gray >= pts[pts.length - 1]!.x) {
        const last = pts[pts.length - 1]!;
        const prev = pts[pts.length - 2] ?? { x: last.x - 1, y: last.y - 1 };
        const slope = last.x > prev.x ? (last.y - prev.y) / (last.x - prev.x) : 1;
        target = last.y + (gray - last.x) * slope;
      } else {
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i]!;
          const b = pts[i + 1]!;
          if (gray >= a.x && gray <= b.x) {
            target = b.x === a.x ? a.y : a.y + ((gray - a.x) / (b.x - a.x)) * (b.y - a.y);
            break;
          }
        }
      }
      const ratio = gray > 0.001 ? target / gray : 1;
      out = mapRgb(rgb, (value) => clamp255(value * ratio));
      break;
    }
    case 'local-adaptation': {
      // Base/detail decomposition: base is the radius-blurred
      // luminance, detail the residual. Strength tone-maps the
      // base, shadow/highlight lift/pull its ends, detail scales
      // the residual back in; colour ratios are preserved.
      const strength = Math.max(0, Math.min(1, (params.strength ?? 50) / 100));
      const detailAmt = Math.max(0, Math.min(2, (params.detail ?? 50) / 50));
      const gray = luminance(rgb);
      const base = params.localLuminance ?? gray;
      const mapped = 255 / (1 + Math.exp(-((base - 128) / Math.max(8, 96 - strength * 72))));
      let tonedBase = base + (mapped - base) * strength;
      tonedBase += ((params.shadow ?? 0) / 100) * Math.max(0, 1 - tonedBase / 128) * 64;
      tonedBase -= ((params.highlight ?? 0) / 100) * Math.max(0, tonedBase / 128 - 1) * 64;
      const target = tonedBase + (gray - base) * detailAmt;
      const ratio = gray > 0.001 ? target / gray : 1;
      out = mapRgb(rgb, (value) => clamp255(value * ratio));
      break;
    }
  }
  if (params.vibrance || params.saturation) {
    out = vibrance(out, params.vibrance ?? 0, params.saturation ?? 0);
  }
  return out;
}

/* ---------- Match / replace / equalize / auto / variations ---------- */

export interface ChannelStats {
  mean: number;
  std: number;
}

export function channelStats(values: number[]): ChannelStats {
  if (values.length === 0) return { mean: 0, std: 0 };
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / values.length;
  return { mean, std: Math.sqrt(variance) };
}

/**
 * Match Colour: per-channel mean/std transfer from source stats to
 * target stats, scaled by luminance/colour intensity, faded toward
 * the original; neutralize removes the target colour cast first.
 */
export function matchColour(
  rgb: Rgb,
  source: Record<'r' | 'g' | 'b', ChannelStats>,
  target: Record<'r' | 'g' | 'b', ChannelStats>,
  params: {
    luminanceIntensity?: number;
    colourIntensity?: number;
    fade?: number;
    neutralize?: boolean;
  } = {},
): Rgb {
  const luminanceIntensity = (params.luminanceIntensity ?? 100) / 100;
  const colourIntensity = (params.colourIntensity ?? 100) / 100;
  const fade = clamp01((params.fade ?? 0) / 100);
  const targetMean = params.neutralize
    ? {
        r: (target.r.mean + target.g.mean + target.b.mean) / 3,
        g: (target.r.mean + target.g.mean + target.b.mean) / 3,
        b: (target.r.mean + target.g.mean + target.b.mean) / 3,
      }
    : { r: target.r.mean, g: target.g.mean, b: target.b.mean };
  return mapRgb(rgb, (value, channel) => {
    const src = source[channel];
    const tgt = target[channel];
    const ratio = src.std > 0 ? tgt.std / src.std : 1;
    const matched =
      (value - src.mean) * (1 + (ratio - 1) * colourIntensity) +
      src.mean +
      (targetMean[channel] - src.mean) * luminanceIntensity;
    return clamp255(matched * (1 - fade) + value * fade);
  });
}

export function replaceColour(rgb: Rgb, target: Rgb, fuzziness: number, shift: HslShift): Rgb {
  const distance = Math.hypot(rgb.r - target.r, rgb.g - target.g, rgb.b - target.b);
  const reach = Math.max(1, (fuzziness / 100) * 441.7);
  const weight = clamp01(1 - distance / reach);
  if (weight === 0) return rgb;
  return hslToRgb(applyHslShift(rgbToHsl(rgb), shift, weight));
}

/** Equalize: CDF LUT from a histogram. */
export function equalizeLut(bins: number[]): number[] {
  const total = bins.reduce((sum, count) => sum + count, 0);
  if (total === 0) return Array.from({ length: 256 }, (_, value) => value);
  let seen = 0;
  let firstNonZero = 0;
  while (firstNonZero < 256 && (bins[firstNonZero] ?? 0) === 0) firstNonZero++;
  const cdfMin = bins[firstNonZero] ?? 0;
  return bins.map((count) => {
    seen += count;
    return Math.round(clamp255(((seen - cdfMin) / Math.max(1, total - cdfMin)) * 255));
  });
}

/**
 * Auto Tone stretches each channel, Auto Contrast stretches the
 * combined histogram uniformly, Auto Colour additionally solves a
 * neutral-midtone gamma per channel (snap neutral midtones).
 */
export function autoAdjust(
  channelBins: Record<'r' | 'g' | 'b', number[]>,
  mode: 'tone' | 'contrast' | 'colour',
  clipPercent = 0.1,
): Record<'r' | 'g' | 'b', LevelsParams> {
  if (mode === 'contrast') {
    const combined = Array.from(
      { length: 256 },
      (_, bin) => (channelBins.r[bin] ?? 0) + (channelBins.g[bin] ?? 0) + (channelBins.b[bin] ?? 0),
    );
    const { black, white } = autoLevelsEndpoints(combined, clipPercent);
    const params = { inputBlack: black, inputWhite: white };
    return { r: params, g: params, b: params };
  }
  const result = {} as Record<'r' | 'g' | 'b', LevelsParams>;
  for (const channel of ['r', 'g', 'b'] as const) {
    const bins = channelBins[channel];
    const { black, white } = autoLevelsEndpoints(bins, clipPercent);
    const params: LevelsParams = { inputBlack: black, inputWhite: white };
    if (mode === 'colour') {
      const total = bins.reduce((sum, count) => sum + count, 0);
      const mean =
        total === 0 ? 127.5 : bins.reduce((sum, count, bin) => sum + count * bin, 0) / total;
      const stretched = clamp01((mean - black) / Math.max(1, white - black));
      if (stretched > 0 && stretched < 1) {
        params.gamma = Math.round((Math.log(stretched) / Math.log(0.5)) * 100) / 100;
      }
    }
    result[channel] = params;
  }
  return result;
}

export type VariationsDirection =
  | 'more-red'
  | 'more-green'
  | 'more-blue'
  | 'more-cyan'
  | 'more-magenta'
  | 'more-yellow'
  | 'lighter'
  | 'darker'
  | 'more-saturated'
  | 'less-saturated';

export function variationsStep(rgb: Rgb, direction: VariationsDirection, fine = false): Rgb {
  const step = fine ? 6 : 18;
  const channelDelta: Partial<Record<VariationsDirection, Rgb>> = {
    'more-red': { r: step, g: 0, b: 0 },
    'more-green': { r: 0, g: step, b: 0 },
    'more-blue': { r: 0, g: 0, b: step },
    'more-cyan': { r: -step, g: 0, b: 0 },
    'more-magenta': { r: 0, g: -step, b: 0 },
    'more-yellow': { r: 0, g: 0, b: -step },
    lighter: { r: step, g: step, b: step },
    darker: { r: -step, g: -step, b: -step },
  };
  const delta = channelDelta[direction];
  if (delta) return mapRgb(rgb, (value, channel) => clamp255(value + delta[channel]));
  return hueSaturation(rgb, {
    saturation: direction === 'more-saturated' ? step : -step,
  });
}

/* ---------- Apply Image / Calculations / layer composition ---------- */

export type ApplyBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'add'
  | 'subtract'
  | 'difference'
  | 'darken'
  | 'lighten';

export function applyBlendValue(base: number, source: number, mode: ApplyBlendMode): number {
  const b = clamp255(base) / 255;
  const s = clamp255(source) / 255;
  switch (mode) {
    case 'multiply':
      return b * s * 255;
    case 'screen':
      return (1 - (1 - b) * (1 - s)) * 255;
    case 'overlay':
      return (b < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)) * 255;
    case 'add':
      return clamp255(base + source);
    case 'subtract':
      return clamp255(base - source + 128);
    case 'difference':
      return Math.abs(base - source);
    case 'darken':
      return Math.min(base, source);
    case 'lighten':
      return Math.max(base, source);
    default:
      return clamp255(source);
  }
}

export interface ApplyImageParams {
  channel?: 'rgb' | 'r' | 'g' | 'b' | 'luminosity';
  invert?: boolean;
  blend?: ApplyBlendMode;
  opacity?: number;
  /** Mask channel value 0–255; absent = unmasked. */
  mask?: number;
  preserveTransparency?: boolean;
  baseAlpha?: number;
}

/**
 * Apply Image / Calculations core: pick a source channel, optional
 * invert, blend with the base, scale by opacity × mask. Preserve
 * transparency keeps the base alpha instead of compositing over it.
 */
export function applyImage(
  base: Rgb,
  source: Rgb,
  params: ApplyImageParams = {},
): { rgb: Rgb; alpha: number } {
  const channel = params.channel ?? 'rgb';
  const picked: Rgb =
    channel === 'rgb'
      ? source
      : channel === 'luminosity'
        ? (() => {
            const grey = luminance(source);
            return { r: grey, g: grey, b: grey };
          })()
        : { r: source[channel], g: source[channel], b: source[channel] };
  const effective = params.invert ? invertRgb(picked) : picked;
  const weight = clamp01(params.opacity ?? 1) * clamp01((params.mask ?? 255) / 255);
  const rgb = mapRgb(base, (value, key) => {
    const blended = applyBlendValue(value, effective[key], params.blend ?? 'normal');
    return clamp255(value * (1 - weight) + blended * weight);
  });
  const baseAlpha = clamp01(params.baseAlpha ?? 1);
  return {
    rgb,
    alpha: params.preserveTransparency ? baseAlpha : baseAlpha + (1 - baseAlpha) * weight,
  };
}

export type CalculationsResult = 'new-channel' | 'selection' | 'new-document';
export const CALCULATIONS_RESULTS: CalculationsResult[] = [
  'new-channel',
  'selection',
  'new-document',
];

/**
 * Adjustment-layer composition: the adjusted result mixes over the
 * base by opacity × mask; a clipped layer only reaches pixels the
 * layer below covers (clipAlpha), blend mode applies first.
 */
export function adjustmentLayerMix(
  base: Rgb,
  adjusted: Rgb,
  params: {
    opacity?: number;
    maskValue?: number;
    clipped?: boolean;
    clipAlpha?: number;
    blend?: ApplyBlendMode;
  } = {},
): Rgb {
  const weight =
    clamp01(params.opacity ?? 1) *
    clamp01((params.maskValue ?? 255) / 255) *
    (params.clipped ? clamp01(params.clipAlpha ?? 0) : 1);
  return mapRgb(base, (value, channel) => {
    const blended = applyBlendValue(value, adjusted[channel], params.blend ?? 'normal');
    return clamp255(value * (1 - weight) + blended * weight);
  });
}
