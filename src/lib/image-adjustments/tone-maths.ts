/**
 * Image slice 35 (§50): pure adjustments & tone maths verifying the
 * §11 surface. RGB triples are 0–255 floats (exposure keeps HDR
 * headroom unclamped); callers own alpha. Formulas match the named
 * controls' documented semantics — Adobe's proprietary constants
 * (legacy brightness/contrast, vibrance weighting, shadows/
 * highlights radius blur) are modelled, not byte-identical.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const clamp255 = (value: number) => Math.min(255, Math.max(0, value));
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const mapRgb = (rgb: Rgb, fn: (value: number, channel: 'r' | 'g' | 'b') => number): Rgb => ({
  r: fn(rgb.r, 'r'),
  g: fn(rgb.g, 'g'),
  b: fn(rgb.b, 'b'),
});
/** Rec. 601 luma, the weighting Photoshop's luminosity readouts use. */
export const luminance = (rgb: Rgb) => 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;

/* ---------- Brightness / Contrast ---------- */

export function brightnessContrastValue(
  value: number,
  brightness: number,
  contrast: number,
  legacy = false,
): number {
  const shift = (brightness / 100) * 255;
  if (legacy) {
    const slope = 1 + contrast / 100;
    return clamp255((value - 127.5) * slope + 127.5 + shift);
  }
  const factor = Math.tan(((contrast / 100 + 1) * Math.PI) / 4);
  return clamp255(((value / 255 - 0.5) * factor + 0.5) * 255 + shift);
}

/* ---------- Levels ---------- */

export interface LevelsParams {
  inputBlack?: number;
  inputWhite?: number;
  gamma?: number;
  outputBlack?: number;
  outputWhite?: number;
}

export function levelsValue(value: number, params: LevelsParams): number {
  const black = params.inputBlack ?? 0;
  const white = Math.max(black + 1, params.inputWhite ?? 255);
  const gamma = Math.max(0.01, params.gamma ?? 1);
  const outBlack = params.outputBlack ?? 0;
  const outWhite = params.outputWhite ?? 255;
  const t = clamp01((value - black) / (white - black));
  return clamp255(outBlack + t ** (1 / gamma) * (outWhite - outBlack));
}

export const levelsLut = (params: LevelsParams): number[] =>
  Array.from({ length: 256 }, (_, value) => Math.round(levelsValue(value, params)));

export function histogram(values: number[]): number[] {
  const bins = new Array<number>(256).fill(0);
  for (const value of values) {
    const bin = Math.round(clamp255(value));
    bins[bin] = (bins[bin] ?? 0) + 1;
  }
  return bins;
}

/** Auto-levels endpoints: clip `clipPercent` of pixels at each end. */
export function autoLevelsEndpoints(
  bins: number[],
  clipPercent: number,
): { black: number; white: number } {
  const total = bins.reduce((sum, count) => sum + count, 0);
  if (total === 0) return { black: 0, white: 255 };
  const clip = (total * clipPercent) / 100;
  let seen = 0;
  let black = 0;
  while (black < 255 && seen + (bins[black] ?? 0) <= clip) {
    seen += bins[black] ?? 0;
    black++;
  }
  seen = 0;
  let white = 255;
  while (white > black && seen + (bins[white] ?? 0) <= clip) {
    seen += bins[white] ?? 0;
    white--;
  }
  return { black, white };
}

/**
 * Eyedropper solve: black/white eyedroppers set the input endpoints
 * to the sampled value; the grey eyedropper solves the gamma that
 * maps the sample to mid-grey.
 */
export function eyedropperLevels(sample: number, target: 'black' | 'grey' | 'white'): LevelsParams {
  if (target === 'black') return { inputBlack: Math.round(clamp255(sample)) };
  if (target === 'white') return { inputWhite: Math.round(clamp255(sample)) };
  const t = clamp01(sample / 255);
  const gamma = t > 0 && t < 1 ? Math.log(t) / Math.log(0.5) : 1;
  return { gamma: Math.round(gamma * 100) / 100 };
}

/* ---------- Curves ---------- */

export interface CurvePoint {
  x: number;
  y: number;
}

export const CURVE_PRESETS: Record<string, CurvePoint[]> = {
  linear: [
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ],
  darker: [
    { x: 0, y: 0 },
    { x: 128, y: 96 },
    { x: 255, y: 255 },
  ],
  lighter: [
    { x: 0, y: 0 },
    { x: 128, y: 160 },
    { x: 255, y: 255 },
  ],
  'increase-contrast': [
    { x: 0, y: 0 },
    { x: 64, y: 48 },
    { x: 192, y: 208 },
    { x: 255, y: 255 },
  ],
  negative: [
    { x: 0, y: 255 },
    { x: 255, y: 0 },
  ],
};

/**
 * Monotone cubic (Fritsch–Carlson) through the control points, so
 * the curve never overshoots between points the way a plain spline
 * does. Points are sorted and clamped; ends extrapolate flat.
 */
export function evaluateCurve(points: CurvePoint[], x: number): number {
  const pts = [...points]
    .map((point) => ({ x: clamp255(point.x), y: clamp255(point.y) }))
    .sort((a, b) => a.x - b.x);
  if (pts.length === 0) return clamp255(x);
  if (pts.length === 1) return pts[0]!.y;
  if (x <= pts[0]!.x) return pts[0]!.y;
  if (x >= pts[pts.length - 1]!.x) return pts[pts.length - 1]!.y;
  const slopes: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1]!.x - pts[i]!.x;
    slopes.push(dx === 0 ? 0 : (pts[i + 1]!.y - pts[i]!.y) / dx);
  }
  const tangents: number[] = [slopes[0]!];
  for (let i = 1; i < pts.length - 1; i++) {
    const before = slopes[i - 1]!;
    const after = slopes[i]!;
    tangents.push(before * after <= 0 ? 0 : (before + after) / 2);
  }
  tangents.push(slopes[slopes.length - 1]!);
  for (let i = 0; i < slopes.length; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const alpha = tangents[i]! / slopes[i]!;
    const beta = tangents[i + 1]! / slopes[i]!;
    const magnitude = alpha * alpha + beta * beta;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      tangents[i] = scale * alpha * slopes[i]!;
      tangents[i + 1] = scale * beta * slopes[i]!;
    }
  }
  let segment = 0;
  while (segment < pts.length - 2 && x > pts[segment + 1]!.x) segment++;
  const p0 = pts[segment]!;
  const p1 = pts[segment + 1]!;
  const dx = p1.x - p0.x;
  const t = dx === 0 ? 0 : (x - p0.x) / dx;
  const t2 = t * t;
  const t3 = t2 * t;
  const value =
    (2 * t3 - 3 * t2 + 1) * p0.y +
    (t3 - 2 * t2 + t) * dx * tangents[segment]! +
    (-2 * t3 + 3 * t2) * p1.y +
    (t3 - t2) * dx * tangents[segment + 1]!;
  return clamp255(value);
}

export const curveLut = (points: CurvePoint[]): number[] =>
  Array.from({ length: 256 }, (_, value) => Math.round(evaluateCurve(points, value)));

/** Draw-curve smoothing: centred moving average over the samples. */
export function smoothDrawCurve(points: CurvePoint[], window = 5): CurvePoint[] {
  const half = Math.floor(window / 2);
  return points.map((point, index) => {
    const slice = points.slice(Math.max(0, index - half), index + half + 1);
    return {
      x: point.x,
      y: slice.reduce((sum, entry) => sum + entry.y, 0) / slice.length,
    };
  });
}

/** Pencil-to-points: Douglas–Peucker simplification of a drawn curve. */
export function simplifyCurvePoints(points: CurvePoint[], epsilon: number): CurvePoint[] {
  if (points.length <= 2) return [...points];
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const length = Math.hypot(dx, dy) || 1;
  let farthest = -1;
  let farthestDistance = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const point = points[i]!;
    const distance =
      Math.abs(dy * point.x - dx * point.y + last.x * first.y - last.y * first.x) / length;
    if (distance > farthestDistance) {
      farthestDistance = distance;
      farthest = i;
    }
  }
  if (farthestDistance <= epsilon) return [first, last];
  const left = simplifyCurvePoints(points.slice(0, farthest + 1), epsilon);
  const right = simplifyCurvePoints(points.slice(farthest), epsilon);
  return [...left.slice(0, -1), ...right];
}

/* ---------- Exposure (32-bit HDR) ---------- */

/**
 * Exposure/offset/gamma in linear float: result is NOT clamped, so
 * HDR values above 255 survive for the 32-bit workflow.
 */
export function exposureValue(
  value: number,
  exposureEv: number,
  offset: number,
  gamma: number,
): number {
  const linear = (value / 255) * 2 ** exposureEv + offset;
  const corrected = Math.sign(linear) * Math.abs(linear) ** (1 / Math.max(0.01, gamma));
  return corrected * 255;
}

/* ---------- HSL family ---------- */

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export function rgbToHsl(rgb: Rgb): Hsl {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const delta = max - min;
  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / delta + 2) * 60;
  else h = ((r - g) / delta + 4) * 60;
  return { h, s, l };
}

export function hslToRgb(hsl: Hsl): Rgb {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = clamp01(hsl.s);
  const l = clamp01(hsl.l);
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - chroma / 2;
  const sector = Math.floor(h / 60) % 6;
  const table: [number, number, number][] = [
    [chroma, x, 0],
    [x, chroma, 0],
    [0, chroma, x],
    [0, x, chroma],
    [x, 0, chroma],
    [chroma, 0, x],
  ];
  const [r, g, b] = table[sector]!;
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

export type HueRange = 'reds' | 'yellows' | 'greens' | 'cyans' | 'blues' | 'magentas';
export const HUE_RANGE_CENTRES: Record<HueRange, number> = {
  reds: 0,
  yellows: 60,
  greens: 120,
  cyans: 180,
  blues: 240,
  magentas: 300,
};

/** Triangular range weight; `overlap` widens the falloff (0–100). */
export function hueRangeWeight(hue: number, range: HueRange, overlap = 0): number {
  const centre = HUE_RANGE_CENTRES[range];
  let distance = Math.abs((((hue - centre) % 360) + 360) % 360);
  if (distance > 180) distance = 360 - distance;
  const halfWidth = 60 + overlap;
  return clamp01(1 - distance / halfWidth);
}

export interface HslShift {
  hue?: number;
  saturation?: number;
  lightness?: number;
}

function applyHslShift(hsl: Hsl, shift: HslShift, weight: number): Hsl {
  const saturation = (shift.saturation ?? 0) / 100;
  const lightness = (shift.lightness ?? 0) / 100;
  return {
    h: hsl.h + (shift.hue ?? 0) * weight,
    s: clamp01(hsl.s * (1 + saturation * weight)),
    l: clamp01(
      lightness >= 0 ? hsl.l + (1 - hsl.l) * lightness * weight : hsl.l * (1 + lightness * weight),
    ),
  };
}

export function hueSaturation(
  rgb: Rgb,
  master: HslShift,
  ranges: Partial<Record<HueRange, HslShift>> = {},
  overlap = 0,
): Rgb {
  let hsl = applyHslShift(rgbToHsl(rgb), master, 1);
  for (const [range, shift] of Object.entries(ranges) as [HueRange, HslShift][]) {
    hsl = applyHslShift(hsl, shift, hueRangeWeight(hsl.h, range, overlap));
  }
  return hslToRgb(hsl);
}

export function colourize(rgb: Rgb, hue: number, saturation: number, lightness: number): Rgb {
  const { l } = rgbToHsl(rgb);
  const shifted = lightness >= 0 ? l + (1 - l) * (lightness / 100) : l * (1 + lightness / 100);
  return hslToRgb({ h: hue, s: clamp01(saturation / 100), l: clamp01(shifted) });
}

/**
 * Vibrance boosts muted colours more than already-saturated ones
 * (and leaves greys grey); the saturation slider is a plain scale.
 */
export function vibrance(rgb: Rgb, vibranceAmount: number, saturation: number): Rgb {
  const hsl = rgbToHsl(rgb);
  const amount = vibranceAmount / 100;
  const boosted = hsl.s + amount * hsl.s * (1 - hsl.s);
  return hslToRgb({
    ...hsl,
    s: clamp01(boosted * (1 + saturation / 100)),
  });
}

/** Photoshop Desaturate: HSL lightness grey. */
export function desaturate(rgb: Rgb): Rgb {
  const grey = rgbToHsl(rgb).l * 255;
  return { r: grey, g: grey, b: grey };
}

/* ---------- Colour balance ---------- */

export interface ColourBalanceParams {
  /** [cyan↔red, magenta↔green, yellow↔blue], each −100…100. */
  shadows?: [number, number, number];
  midtones?: [number, number, number];
  highlights?: [number, number, number];
  preserveLuminosity?: boolean;
}

export function colourBalance(rgb: Rgb, params: ColourBalanceParams): Rgb {
  const t = luminance(rgb) / 255;
  const weights: [number, number, number] = [(1 - t) * (1 - t), 1 - Math.abs(2 * t - 1), t * t];
  const bands = [params.shadows, params.midtones, params.highlights];
  const delta: [number, number, number] = [0, 0, 0];
  bands.forEach((band, bandIndex) => {
    if (!band) return;
    for (let channel = 0; channel < 3; channel++) {
      delta[channel] = delta[channel]! + (band[channel]! / 100) * 127.5 * weights[bandIndex]!;
    }
  });
  let out: Rgb = {
    r: clamp255(rgb.r + delta[0]),
    g: clamp255(rgb.g + delta[1]),
    b: clamp255(rgb.b + delta[2]),
  };
  if (params.preserveLuminosity) {
    const shift = luminance(rgb) - luminance(out);
    out = mapRgb(out, (value) => clamp255(value + shift));
  }
  return out;
}

/* ---------- Black & white / photo filter ---------- */

export type BlackWhiteWeights = Record<HueRange, number>;
export const BLACK_WHITE_PRESETS: Record<string, BlackWhiteWeights> = {
  default: { reds: 40, yellows: 60, greens: 40, cyans: 60, blues: 20, magentas: 80 },
  'red-filter': { reds: 120, yellows: 80, greens: 20, cyans: 0, blues: -20, magentas: 40 },
  'yellow-filter': { reds: 80, yellows: 120, greens: 60, cyans: 20, blues: 0, magentas: 40 },
  'green-filter': { reds: 20, yellows: 60, greens: 120, cyans: 60, blues: 0, magentas: 20 },
  'blue-filter': { reds: 0, yellows: 20, greens: 40, cyans: 80, blues: 120, magentas: 60 },
  infrared: { reds: 120, yellows: 100, greens: 80, cyans: 40, blues: -40, magentas: 60 },
};

/**
 * Per-colour slider mix: the slider interpolated at the pixel's hue
 * scales its HSL lightness (50 = neutral); greys pass through.
 * Optional tint mixes the grey toward the tint colour.
 */
export function blackWhite(
  rgb: Rgb,
  weights: BlackWhiteWeights,
  tint?: { colour: Rgb; amount: number },
): Rgb {
  const hsl = rgbToHsl(rgb);
  let slider = 50;
  if (hsl.s > 0) {
    slider = 0;
    let totalWeight = 0;
    for (const range of Object.keys(HUE_RANGE_CENTRES) as HueRange[]) {
      const weight = hueRangeWeight(hsl.h, range);
      slider += weight * weights[range];
      totalWeight += weight;
    }
    if (totalWeight > 0) slider /= totalWeight;
  }
  const grey = clamp255(hsl.l * 255 * (slider / 50));
  const base: Rgb = { r: grey, g: grey, b: grey };
  if (!tint) return base;
  const amount = clamp01(tint.amount);
  const lum = grey / 255;
  return mapRgb(base, (value, channel) =>
    clamp255(value * (1 - amount) + tint.colour[channel] * lum * amount),
  );
}

export function photoFilter(
  rgb: Rgb,
  filterColour: Rgb,
  density: number,
  preserveLuminosity = true,
): Rgb {
  const average = Math.max(1, (filterColour.r + filterColour.g + filterColour.b) / 3);
  const amount = clamp01(density);
  let out = mapRgb(rgb, (value, channel) =>
    clamp255(value * (1 - amount) + value * (filterColour[channel] / average) * amount),
  );
  if (preserveLuminosity) {
    const shift = luminance(rgb) - luminance(out);
    out = mapRgb(out, (value) => clamp255(value + shift));
  }
  return out;
}

/* ---------- Channel mixer / selective colour / colour lookup ---------- */

export interface MixerRow {
  r: number;
  g: number;
  b: number;
  constant?: number;
}

export function channelMixer(
  rgb: Rgb,
  rows: { r: MixerRow; g: MixerRow; b: MixerRow },
  monochrome = false,
): Rgb {
  const mix = (row: MixerRow) =>
    clamp255(
      (row.r / 100) * rgb.r +
        (row.g / 100) * rgb.g +
        (row.b / 100) * rgb.b +
        ((row.constant ?? 0) / 100) * 255,
    );
  if (monochrome) {
    const grey = mix(rows.r);
    return { r: grey, g: grey, b: grey };
  }
  return { r: mix(rows.r), g: mix(rows.g), b: mix(rows.b) };
}

export type SelectiveRange = HueRange | 'whites' | 'neutrals' | 'blacks';

function selectiveWeight(rgb: Rgb, range: SelectiveRange): number {
  const { h, s, l } = rgbToHsl(rgb);
  if (range === 'whites') return clamp01((l - 0.75) * 4) * (1 - s);
  if (range === 'blacks') return clamp01((0.25 - l) * 4) * (1 - s);
  if (range === 'neutrals') return (1 - s) * clamp01(1 - Math.abs(2 * l - 1));
  return hueRangeWeight(h, range) * s;
}

/** Selective Colour: CMYK slider deltas, relative (%) or absolute. */
export function selectiveColour(
  rgb: Rgb,
  range: SelectiveRange,
  cmyk: { c?: number; m?: number; y?: number; k?: number },
  method: 'relative' | 'absolute' = 'relative',
): Rgb {
  const weight = selectiveWeight(rgb, range);
  if (weight === 0) return rgb;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const k = 1 - Math.max(r, g, b);
  const denom = Math.max(1e-6, 1 - k);
  const adjust = (component: number, delta: number) => {
    const change = method === 'relative' ? component * (delta / 100) : delta / 100;
    return clamp01(component + change * weight);
  };
  const c = adjust((1 - r - k) / denom, cmyk.c ?? 0);
  const m = adjust((1 - g - k) / denom, cmyk.m ?? 0);
  const y = adjust((1 - b - k) / denom, cmyk.y ?? 0);
  const kk = adjust(k, cmyk.k ?? 0);
  return {
    r: 255 * (1 - c) * (1 - kk),
    g: 255 * (1 - m) * (1 - kk),
    b: 255 * (1 - y) * (1 - kk),
  };
}

/**
 * Colour Lookup: trilinear sample of a size³ 3D LUT cube
 * (entries 0–1, red fastest). .cube/ICC parsing stays §14 content.
 */
export function colourLookup(rgb: Rgb, size: number, cube: number[]): Rgb {
  const axis = (value: number) => {
    const scaled = clamp01(value / 255) * (size - 1);
    const low = Math.min(size - 2, Math.floor(scaled));
    return { low, fraction: scaled - low };
  };
  const axes = [axis(rgb.r), axis(rgb.g), axis(rgb.b)];
  const sample = (dr: number, dg: number, db: number, channel: number) =>
    cube[
      (((axes[2]!.low + db) * size + (axes[1]!.low + dg)) * size + (axes[0]!.low + dr)) * 3 +
        channel
    ] ?? 0;
  const out = [0, 0, 0];
  for (let channel = 0; channel < 3; channel++) {
    let value = 0;
    for (let dr = 0; dr <= 1; dr++)
      for (let dg = 0; dg <= 1; dg++)
        for (let db = 0; db <= 1; db++) {
          const weight =
            (dr ? axes[0]!.fraction : 1 - axes[0]!.fraction) *
            (dg ? axes[1]!.fraction : 1 - axes[1]!.fraction) *
            (db ? axes[2]!.fraction : 1 - axes[2]!.fraction);
          value += weight * sample(dr, dg, db, channel);
        }
    out[channel] = clamp255(value * 255);
  }
  return { r: out[0]!, g: out[1]!, b: out[2]! };
}

/* ---------- Invert / posterize / threshold / gradient map ---------- */

export const invertRgb = (rgb: Rgb): Rgb => mapRgb(rgb, (value) => 255 - value);

export function posterizeValue(value: number, levels: number): number {
  const steps = Math.max(2, Math.round(levels));
  return clamp255(Math.round((clamp255(value) / 255) * (steps - 1)) * (255 / (steps - 1)));
}

export const thresholdValue = (value: number, level: number) =>
  clamp255(value) >= level ? 255 : 0;

export interface GradientStop {
  pos: number;
  colour: Rgb;
}

export function gradientMap(rgb: Rgb, stops: GradientStop[], reverse = false): Rgb {
  const sorted = [...stops].sort((a, b) => a.pos - b.pos);
  if (sorted.length === 0) return rgb;
  let t = luminance(rgb) / 255;
  if (reverse) t = 1 - t;
  if (t <= sorted[0]!.pos) return sorted[0]!.colour;
  const last = sorted[sorted.length - 1]!;
  if (t >= last.pos) return last.colour;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (t >= a.pos && t <= b.pos) {
      const fraction = b.pos === a.pos ? 0 : (t - a.pos) / (b.pos - a.pos);
      return mapRgb(a.colour, (value, channel) => value + (b.colour[channel] - value) * fraction);
    }
  }
  return last.colour;
}

/* ---------- Shadows/highlights + HDR toning ---------- */

export interface ShadowsHighlightsParams {
  shadowsAmount?: number;
  shadowsTone?: number;
  highlightsAmount?: number;
  highlightsTone?: number;
  colourCorrection?: number;
  midtoneContrast?: number;
  blackClip?: number;
  whiteClip?: number;
}

/**
 * Amount/tone masks from luminance; the radius blur of the mask is
 * the live pipeline's job (partial). Colour correction re-saturates
 * the lifted areas, midtone contrast applies an S-curve, clips
 * remap the endpoints.
 */
export function shadowsHighlights(rgb: Rgb, params: ShadowsHighlightsParams): Rgb {
  const t = luminance(rgb) / 255;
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
  'exposure-gamma' | 'highlight-compression' | 'equalize-histogram' | 'local-adaptation';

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
    case 'local-adaptation': {
      const strength = (params.strength ?? 50) / 100;
      const detail = (params.detail ?? 50) / 100;
      out = shadowsHighlights(rgb, {
        shadowsAmount: (params.shadow ?? 0) * strength,
        highlightsAmount: (params.highlight ?? 0) * strength,
        midtoneContrast: detail * 40,
      });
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
