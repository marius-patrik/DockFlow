import { LENS_PROFILES } from '@dockflow/plugin-image/functions/image-raw-panels';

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

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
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
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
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

export function curveLut(points: CurvePoint[] | undefined): Float32Array | null {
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
export function blurRgb(src: Float32Array, w: number, h: number, radius: number): Float32Array {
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

export function sampleBilinear(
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
export function warpGeometry(
  src: Float32Array,
  w: number,
  h: number,
  s: RawSettings,
): Float32Array {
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

export const MIXER_CENTRES: [keyof NonNullable<RawSettings['colorMixer']>, number][] = [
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
export function tonePipeline(src: Float32Array, s: RawSettings): Float32Array {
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

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
