import sharp from 'sharp';
import { LENS_PROFILES } from '../lib/image-raw-panels';
import { segmentMask } from './image-ai';
import type { ImageDocument, ImageLayer } from './image-core';

/**
 * Image slice 7: Camera Raw develop + HDR / panorama / focus-stack merges
 * (docs/plans/photoshop-editor.md §8 slice 7). Pure server pixel work over
 * raw RGBA buffers with the existing sharp stack — no new dependencies.
 * Develop settings are stored on the layer next to the untouched source
 * PNG, so re-editing sliders re-renders from source (non-destructive,
 * smart-object style). Merges align by integer shift search and blend
 * deterministically; every procedure auto-exposes as an MCP tool.
 */

export type WhiteBalancePreset =
  | 'as-shot'
  | 'auto'
  | 'daylight'
  | 'cloudy'
  | 'shade'
  | 'tungsten'
  | 'fluorescent'
  | 'flash'
  | 'custom';
export type RawProfile = 'color' | 'monochrome' | 'landscape' | 'portrait' | 'vivid' | 'flat';
export interface CurvePoint {
  x: number;
  y: number;
}
export interface GradeWheel {
  hue?: number | undefined;
  saturation?: number | undefined;
  luminance?: number | undefined;
}
export interface RawSettings {
  profile?: RawProfile | undefined;
  profileAmount?: number | undefined; // 0..200, default 100
  whiteBalance?: WhiteBalancePreset | undefined;
  temperature?: number | undefined; // Kelvin 2000..50000
  tint?: number | undefined; // -150..150
  exposure?: number | undefined; // EV -5..5
  contrast?: number | undefined;
  highlights?: number | undefined;
  shadows?: number | undefined;
  whites?: number | undefined;
  blacks?: number | undefined;
  texture?: number | undefined;
  clarity?: number | undefined;
  dehaze?: number | undefined;
  vibrance?: number | undefined;
  saturation?: number | undefined;
  /** Parametric curve regions + point curves (0..255 coordinates). */
  curveShadows?: number | undefined;
  curveDarks?: number | undefined;
  curveLights?: number | undefined;
  curveHighlights?: number | undefined;
  curvePoints?: CurvePoint[] | undefined;
  curveRed?: CurvePoint[] | undefined;
  curveGreen?: CurvePoint[] | undefined;
  curveBlue?: CurvePoint[] | undefined;
  /** Colour mixer: 8 ranges, each hue/saturation/luminance -100..100. */
  colorMixer?:
    | Partial<
        Record<
          'red' | 'orange' | 'yellow' | 'green' | 'aqua' | 'blue' | 'purple' | 'magenta',
          {
            hue?: number | undefined;
            saturation?: number | undefined;
            luminance?: number | undefined;
          }
        >
      >
    | undefined;
  grading?:
    | {
        shadows?: GradeWheel | undefined;
        midtones?: GradeWheel | undefined;
        highlights?: GradeWheel | undefined;
        global?: GradeWheel | undefined;
        blending?: number | undefined; // 0..100
        balance?: number | undefined; // -100..100
      }
    | undefined;
  detail?:
    | {
        sharpenAmount?: number | undefined; // 0..150
        sharpenRadius?: number | undefined; // 0.5..3
        sharpenDetail?: number | undefined;
        sharpenMasking?: number | undefined; // 0..100
        noiseLuminance?: number | undefined; // 0..100
        noiseColor?: number | undefined; // 0..100
        noiseDetail?: number | undefined;
        noiseContrast?: number | undefined;
        noiseSmoothness?: number | undefined;
        aiDenoise?: number | undefined; // 0..100
        rawEnhance?: boolean | undefined;
      }
    | undefined;
  optics?:
    | {
        chromaticAberration?: boolean | undefined;
        caRedCyan?: number | undefined; // -100..100, sub-pixel channel shift
        caBlueYellow?: number | undefined;
        defringePurpleAmount?: number | undefined; // 0..20
        defringePurpleHue?: [number, number] | undefined;
        defringeGreenAmount?: number | undefined;
        defringeGreenHue?: [number, number] | undefined;
        lensDistortion?: number | undefined; // -100..100 barrel/pincushion
        vignetteCorrection?: number | undefined; // 0..100
        enableLensProfile?: boolean | undefined;
        lensProfile?: string | undefined; // LENS_PROFILES id
      }
    | undefined;
  geometry?:
    | {
        upright?: 'off' | 'auto' | 'level' | 'vertical' | 'full' | 'guided' | undefined;
        distortion?: number | undefined;
        vertical?: number | undefined;
        horizontal?: number | undefined;
        rotate?: number | undefined; // degrees -45..45
        scale?: number | undefined; // 50..150 %
        aspect?: number | undefined;
        xOffset?: number | undefined;
        yOffset?: number | undefined;
        constrainCrop?: boolean | undefined;
        guidedLines?: { x0: number; y0: number; x1: number; y1: number }[] | undefined;
      }
    | undefined;
  effects?:
    | {
        grainAmount?: number | undefined; // 0..100
        grainSize?: number | undefined; // 0..100
        grainRoughness?: number | undefined; // 0..100
        vignetteAmount?: number | undefined; // -100..100
        vignetteMidpoint?: number | undefined; // 0..100
        vignetteRoundness?: number | undefined; // -100..100
        vignetteFeather?: number | undefined; // 0..100
        vignetteHighlights?: number | undefined; // 0..100
      }
    | undefined;
  calibration?:
    | {
        processVersion?: number | undefined;
        shadowTint?: number | undefined;
        redPrimaryHue?: number | undefined;
        redPrimarySaturation?: number | undefined;
        greenPrimaryHue?: number | undefined;
        greenPrimarySaturation?: number | undefined;
        bluePrimaryHue?: number | undefined;
        bluePrimarySaturation?: number | undefined;
      }
    | undefined;
  /** Point colour: sampled hue centre + range, hue/sat/lum shifts. */
  pointColor?:
    | {
        hue?: number | undefined; // sampled centre 0..360
        range?: number | undefined; // 0..100 band width
        hueShift?: number | undefined; // -100..100
        saturationShift?: number | undefined;
        luminanceShift?: number | undefined;
      }
    | undefined;
  /** Heal panel spots (pixel coords in source space). */
  healSpots?:
    | {
        x: number;
        y: number;
        radius: number;
        mode?: 'remove' | 'heal' | 'clone' | undefined;
        opacity?: number | undefined; // 0..1
        sourceX?: number | undefined;
        sourceY?: number | undefined;
      }[]
    | undefined;
  redEyeSpots?: { x: number; y: number; radius: number }[] | undefined;
  /** Crop panel: fractional rect of the source + straighten/flip. */
  crop?:
    | {
        x?: number | undefined; // 0..1
        y?: number | undefined;
        width?: number | undefined; // 0..1
        height?: number | undefined;
        straighten?: number | undefined; // degrees -45..45
        flipHorizontal?: boolean | undefined;
        flipVertical?: boolean | undefined;
      }
    | undefined;
  seed?: number | undefined;
}
export interface RawMask {
  id?: string | undefined;
  name?: string | undefined;
  kind:
    | 'linear'
    | 'radial'
    | 'brush'
    | 'color-range'
    | 'luminance-range'
    | 'subject'
    | 'sky'
    | 'background'
    | 'people'
    | 'objects'
    | 'depth-range';
  mode?: 'add' | 'subtract' | 'intersect' | undefined;
  invert?: boolean | undefined;
  feather?: number | undefined; // 0..100
  /** linear: gradient from (x0,y0) to (x1,y1); radial: centre + radii. */
  x0?: number | undefined;
  y0?: number | undefined;
  x1?: number | undefined;
  y1?: number | undefined;
  radiusX?: number | undefined;
  radiusY?: number | undefined;
  rotation?: number | undefined;
  strokes?:
    | { points: { x: number; y: number }[]; radius: number; flow?: number | undefined }[]
    | undefined;
  color?: { r: number; g: number; b: number } | undefined;
  range?: number | undefined; // 0..100 tolerance / luminance band width
  luminance?: number | undefined; // 0..100 centre for luminance-range
  settings: RawSettings;
}
export interface RawPreset {
  id: string;
  name: string;
  settings: RawSettings;
  builtin?: boolean | undefined;
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const clamp255 = (v: number) => clamp(Math.round(v), 0, 255);
export const s100 = (v: number | undefined) => clamp(v ?? 0, -100, 100) / 100;

export const WB_TEMPERATURES: Record<Exclude<WhiteBalancePreset, 'custom'>, number> = {
  'as-shot': 5500,
  auto: 5500,
  daylight: 5500,
  cloudy: 6500,
  shade: 7500,
  tungsten: 2850,
  fluorescent: 3800,
  flash: 5500,
};

/** Kelvin -> approximate RGB gains (Tanner Helland fit), normalised to 5500K. */
export function whiteBalanceGains(temperature: number, tint: number): [number, number, number] {
  const kelvinRgb = (k: number): [number, number, number] => {
    const t = clamp(k, 1000, 40000) / 100;
    const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
    const g =
      t <= 66
        ? 99.4708025861 * Math.log(t) - 161.1195681661
        : 288.1221695283 * (t - 60) ** -0.0755148492;
    const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
    return [clamp(r, 1, 255), clamp(g, 1, 255), clamp(b, 1, 255)];
  };
  const [r, g, b] = kelvinRgb(temperature);
  const [nr, ng, nb] = kelvinRgb(5500);
  // A higher set temperature means the scene light was bluer, so warm the image.
  const tintGain = 1 + clamp(tint, -150, 150) / 600;
  return [(nr / r) ** 0.5, (ng / g) ** 0.5 / tintGain, (nb / b) ** 0.5];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return [h, s, l];
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const seg: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r, g, b] = seg[Math.min(5, Math.floor(h / 60))]!;
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function curveLut(points: CurvePoint[] | undefined): Float32Array | null {
  if (!points || points.length < 2) return null;
  const pts = [...points]
    .map((p) => ({ x: clamp(p.x, 0, 255), y: clamp(p.y, 0, 255) }))
    .sort((a, b) => a.x - b.x);
  const lut = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1]!.x < v) i++;
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const t = b.x === a.x ? 0 : clamp((v - a.x) / (b.x - a.x), 0, 1);
    lut[v] = a.y + (b.y - a.y) * t;
  }
  return lut;
}

/** Separable box blur over RGB (alpha untouched), float precision. */
function blurRgb(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius));
  const tmp = new Float32Array(src);
  const out = new Float32Array(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += src[(y * w + clamp(x + k, 0, w - 1)) * 4 + c]!;
        tmp[i + c] = sum / (2 * r + 1);
      }
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += tmp[(clamp(y + k, 0, h - 1) * w + x) * 4 + c]!;
        out[i + c] = sum / (2 * r + 1);
      }
    }
  return out;
}

function sampleBilinear(
  src: Float32Array,
  w: number,
  h: number,
  x: number,
  y: number,
  out: number[],
) {
  const x0 = clamp(Math.floor(x), 0, w - 1);
  const y0 = clamp(Math.floor(y), 0, h - 1);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = clamp(x - x0, 0, 1);
  const fy = clamp(y - y0, 0, 1);
  for (let c = 0; c < 4; c++) {
    const top = src[(y0 * w + x0) * 4 + c]! * (1 - fx) + src[(y0 * w + x1) * 4 + c]! * fx;
    const bot = src[(y1 * w + x0) * 4 + c]! * (1 - fx) + src[(y1 * w + x1) * 4 + c]! * fx;
    out[c] = top * (1 - fy) + bot * fy;
  }
}

/** Geometry + optics warp: rotate/scale/aspect/perspective/distortion/CA. */
function warpGeometry(src: Float32Array, w: number, h: number, s: RawSettings): Float32Array {
  const g = s.geometry ?? {};
  const o = s.optics ?? {};
  const lens =
    o.enableLensProfile && o.lensProfile
      ? LENS_PROFILES.find((profile) => profile.id === o.lensProfile)
      : undefined;
  const distortion =
    s100(g.distortion) * 0.35 +
    s100(o.lensDistortion) * 0.35 +
    (lens ? s100(lens.distortion) * 0.35 : 0);
  // Guided upright: mean deviation of drawn lines from the nearest axis.
  let guidedDeg = 0;
  if (g.upright === 'guided' && g.guidedLines?.length) {
    let sum = 0;
    for (const line of g.guidedLines) {
      let deg = (Math.atan2(line.y1 - line.y0, line.x1 - line.x0) * 180) / Math.PI;
      deg = ((deg % 90) + 90) % 90;
      if (deg > 45) deg -= 90;
      sum += deg;
    }
    guidedDeg = clamp(sum / g.guidedLines.length, -45, 45);
  }
  const rotate = ((clamp(g.rotate ?? 0, -45, 45) - guidedDeg) * Math.PI) / 180;
  const scale = clamp(g.scale ?? 100, 50, 150) / 100;
  const aspect = 1 + s100(g.aspect) * 0.5;
  const vertical = s100(g.vertical) * 0.4;
  const horizontal = s100(g.horizontal) * 0.4;
  const caR = (s100(o.caRedCyan) + (lens ? s100(lens.caRedCyan) : 0)) * 3;
  const caB = (s100(o.caBlueYellow) + (lens ? s100(lens.caBlueYellow) : 0)) * 3;
  if (
    !distortion &&
    !rotate &&
    scale === 1 &&
    aspect === 1 &&
    !vertical &&
    !horizontal &&
    !g.xOffset &&
    !g.yOffset &&
    !caR &&
    !caB
  )
    return src;
  const out = new Float32Array(src.length);
  const cx = w / 2;
  const cy = h / 2;
  const norm = Math.max(w, h) / 2;
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let nx = (x - cx) / norm;
      let ny = (y - cy) / norm;
      const r2 = nx * nx + ny * ny;
      const dScale = 1 + distortion * r2;
      nx *= dScale;
      ny *= dScale;
      // Perspective (upright vertical/horizontal) approximation.
      nx /= 1 + horizontal * nx;
      ny /= 1 + vertical * ny;
      const cos = Math.cos(-rotate);
      const sin = Math.sin(-rotate);
      const rx = (nx * cos - ny * sin) / (scale * aspect);
      const ry = (nx * sin + ny * cos) / scale;
      const sx = rx * norm + cx - (g.xOffset ?? 0);
      const sy = ry * norm + cy - (g.yOffset ?? 0);
      const i = (y * w + x) * 4;
      sampleBilinear(src, w, h, sx + caR, sy, px);
      out[i] = px[0]!;
      sampleBilinear(src, w, h, sx, sy, px);
      out[i + 1] = px[1]!;
      out[i + 3] = px[3]!;
      sampleBilinear(src, w, h, sx + caB, sy, px);
      out[i + 2] = px[2]!;
      if (g.constrainCrop && (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1)) out[i + 3] = 0;
    }
  return out;
}

const MIXER_CENTRES: [keyof NonNullable<RawSettings['colorMixer']>, number][] = [
  ['red', 0],
  ['orange', 30],
  ['yellow', 60],
  ['green', 120],
  ['aqua', 180],
  ['blue', 240],
  ['purple', 280],
  ['magenta', 320],
];

/** Per-pixel tone/colour pipeline (everything except warp/detail/effects). */
function tonePipeline(src: Float32Array, s: RawSettings): Float32Array {
  const out = new Float32Array(src);
  const preset = s.whiteBalance ?? 'as-shot';
  const temp = preset === 'custom' ? (s.temperature ?? 5500) : WB_TEMPERATURES[preset];
  const [gr, gg, gb] = whiteBalanceGains(temp, s.tint ?? 0);
  const exposureGain = 2 ** clamp(s.exposure ?? 0, -5, 5);
  const profile = s.profile ?? 'color';
  const profileAmt = clamp(s.profileAmount ?? 100, 0, 200) / 100;
  const lut = curveLut(s.curvePoints);
  const lutR = curveLut(s.curveRed);
  const lutG = curveLut(s.curveGreen);
  const lutB = curveLut(s.curveBlue);
  const cal = s.calibration ?? {};
  const grading = s.grading ?? {};
  const blendAmt = clamp(grading.blending ?? 50, 0, 100) / 100;
  const balance = s100(grading.balance);
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    let r = out[i]! * gr * exposureGain;
    let g = out[i + 1]! * gg * exposureGain;
    let b = out[i + 2]! * gb * exposureGain;
    // Calibration primaries: rotate each primary's contribution in HSL space.
    if (cal.redPrimaryHue || cal.greenPrimaryHue || cal.bluePrimaryHue) {
      const [h, sat, li] = rgbToHsl(clamp255(r), clamp255(g), clamp255(b));
      const shift =
        (r / 255) * s100(cal.redPrimaryHue) * 30 +
        (g / 255) * s100(cal.greenPrimaryHue) * 30 +
        (b / 255) * s100(cal.bluePrimaryHue) * 30;
      [r, g, b] = hslToRgb(h + shift, sat, li);
    }
    if (cal.shadowTint) {
      const dark = 1 - luma(r, g, b) / 255;
      g += s100(cal.shadowTint) * 24 * dark * dark;
    }
    // Tone sliders operate on luminance with soft region weights.
    const tone = (v: number) => {
      let x = v / 255;
      const lum = clamp(x, 0, 1);
      x += s100(s.shadows) * 0.35 * (1 - lum) ** 2 * lum * 4 * 0.25;
      x += s100(s.highlights) * 0.35 * lum ** 2 * (1 - lum) * 4 * 0.25;
      x += s100(s.whites) * 0.25 * Math.max(0, lum - 0.6) ** 2 * 6.25;
      x += s100(s.blacks) * 0.25 * Math.max(0, 0.4 - lum) ** 2 * 6.25;
      x = (x - 0.5) * (1 + s100(s.contrast) * 0.9) + 0.5;
      // Parametric curve regions.
      x += s100(s.curveShadows) * 0.2 * Math.max(0, 0.25 - lum) * 4 * lum * 4 * 0.25;
      x += s100(s.curveDarks) * 0.2 * Math.exp(-((lum - 0.35) ** 2) / 0.02) * 0.5;
      x += s100(s.curveLights) * 0.2 * Math.exp(-((lum - 0.65) ** 2) / 0.02) * 0.5;
      x += s100(s.curveHighlights) * 0.2 * Math.max(0, lum - 0.75) * 4 * (1 - lum) * 4 * 0.25;
      return x * 255;
    };
    r = tone(r);
    g = tone(g);
    b = tone(b);
    if (lut) {
      r = lut[clamp255(r)]!;
      g = lut[clamp255(g)]!;
      b = lut[clamp255(b)]!;
    }
    if (lutR) r = lutR[clamp255(r)]!;
    if (lutG) g = lutG[clamp255(g)]!;
    if (lutB) b = lutB[clamp255(b)]!;
    // Profile + vibrance/saturation + colour mixer in HSL.
    let [h, sat, li] = rgbToHsl(clamp255(r), clamp255(g), clamp255(b));
    if (profile === 'monochrome') sat *= 1 - profileAmt;
    else if (profile === 'vivid') sat *= 1 + 0.45 * profileAmt;
    else if (profile === 'landscape') {
      sat *= 1 + 0.3 * profileAmt;
      if (h > 60 && h < 180) sat *= 1 + 0.2 * profileAmt;
    } else if (profile === 'portrait') sat *= 1 - 0.12 * profileAmt;
    else if (profile === 'flat') {
      sat *= 1 - 0.35 * profileAmt;
      li = li * (1 - 0.2 * profileAmt) + 0.1 * profileAmt;
    }
    sat *= 1 + s100(s.saturation);
    sat *= 1 + s100(s.vibrance) * (1 - sat);
    if (s.colorMixer) {
      for (const [name, centre] of MIXER_CENTRES) {
        const adj = s.colorMixer[name];
        if (!adj) continue;
        const dist = Math.min(Math.abs(h - centre), 360 - Math.abs(h - centre));
        const weight = Math.max(0, 1 - dist / 60) * Math.min(1, sat * 3);
        h += s100(adj.hue) * 45 * weight;
        sat *= 1 + s100(adj.saturation) * weight;
        li += s100(adj.luminance) * 0.25 * weight;
      }
    }
    if (s.pointColor) {
      const centre = (((s.pointColor.hue ?? 0) % 360) + 360) % 360;
      const band = 10 + clamp(s.pointColor.range ?? 50, 0, 100) * 1.1;
      const dist = Math.min(Math.abs(h - centre), 360 - Math.abs(h - centre));
      const weight = Math.max(0, 1 - dist / band) ** 2 * Math.min(1, sat * 3);
      h += s100(s.pointColor.hueShift) * 60 * weight;
      sat *= 1 + s100(s.pointColor.saturationShift) * weight;
      li += s100(s.pointColor.luminanceShift) * 0.3 * weight;
    }
    [r, g, b] = hslToRgb(h, clamp(sat, 0, 1), clamp(li, 0, 1));
    // Colour grading wheels.
    const lum01 = clamp(luma(r, g, b) / 255, 0, 1);
    const wheels: [GradeWheel | undefined, number][] = [
      [grading.shadows, Math.max(0, 1 - lum01 * 2 + balance * 0.5) ** (1 + blendAmt)],
      [grading.midtones, 1 - Math.abs(lum01 - 0.5 + balance * 0.15) * 2],
      [grading.highlights, Math.max(0, lum01 * 2 - 1 + balance * 0.5) ** (1 + blendAmt)],
      [grading.global, 1],
    ];
    for (const [wheel, weight] of wheels) {
      if (!wheel?.saturation) continue;
      const [wr, wg, wb] = hslToRgb(wheel.hue ?? 0, 1, 0.5);
      const amt = (clamp(wheel.saturation, 0, 100) / 100) * clamp(weight, 0, 1) * 0.5;
      r += (wr - 128) * amt;
      g += (wg - 128) * amt;
      b += (wb - 128) * amt;
      const lumShift = s100(wheel.luminance) * 32 * clamp(weight, 0, 1);
      r += lumShift;
      g += lumShift;
      b += lumShift;
    }
    // Defringe: desaturate purple/green fringe hues near edges of saturation.
    const o = s.optics ?? {};
    if (o.defringePurpleAmount || o.defringeGreenAmount) {
      const [fh, fs, fl] = rgbToHsl(clamp255(r), clamp255(g), clamp255(b));
      const inRange = (range: [number, number] | undefined, dflt: [number, number]) => {
        const [lo, hi] = range ?? dflt;
        return fh >= lo && fh <= hi;
      };
      let desat = 0;
      if (o.defringePurpleAmount && inRange(o.defringePurpleHue, [250, 330]))
        desat = Math.max(desat, clamp(o.defringePurpleAmount, 0, 20) / 20);
      if (o.defringeGreenAmount && inRange(o.defringeGreenHue, [60, 170]))
        desat = Math.max(desat, clamp(o.defringeGreenAmount, 0, 20) / 20);
      if (desat) [r, g, b] = hslToRgb(fh, fs * (1 - desat * 0.8), fl);
    }
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
  }
  return out;
}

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
function applyHealSpots(out: Float32Array, w: number, h: number, s: RawSettings) {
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
function applyRedEyeSpots(out: Float32Array, w: number, h: number, s: RawSettings) {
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
  const { data, width, height } = await decodeLayer({ ...layer, pngBase64: source });
  let developed = developRaw(data, width, height, settings, masks);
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
