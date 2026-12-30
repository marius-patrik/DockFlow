/** Part 2 of 4 — split from ../image-core.ts; entry re-exports all parts. */
import { buildIccProfile, embedPsdIcc } from '@dockflow/plugin-image/functions/image-colour';
import { type Layer as PsdLayer, writePsdBuffer } from 'ag-psd';
import sharp from 'sharp';
import type {
  AdjustmentParams,
  AdjustmentType,
  BlendMode,
  ImageDocument,
  RgbLike,
} from './part-01';
import { toBlend } from './part-01';
import { exportPng } from './part-03';

export async function savePsd(
  doc: ImageDocument,
  options: { psb?: boolean; embedProfile?: boolean } = {},
): Promise<Buffer> {
  const children: PsdLayer[] = [];
  for (const layer of doc.layers) {
    const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    children.push({
      name: layer.name,
      hidden: !layer.visible,
      opacity: layer.opacity,
      blendMode: toBlend(layer.blendMode) as NonNullable<PsdLayer['blendMode']>,
      left: 0,
      top: 0,
      right: info.width,
      bottom: info.height,
      imageData: { width: info.width, height: info.height, data: new Uint8ClampedArray(data) },
    });
  }
  const composite = await exportPng(doc);
  const { data, info } = await sharp(composite)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const psd = writePsdBuffer(
    {
      width: doc.width,
      height: doc.height,
      children,
      imageData: { width: info.width, height: info.height, data: new Uint8ClampedArray(data) },
    },
    { psb: options.psb ?? false },
  );
  // Embed the document space as image resource 1039, like a
  // Photoshop save; configurable off at export.
  if (options.embedProfile === false) return psd;
  return Buffer.from(embedPsdIcc(new Uint8Array(psd), buildIccProfile(doc.profile ?? 'srgb')));
}

/** Slice 3: non-destructive stack compositor. Sequential raw compositing:
 * adjustment layers transform the accumulated composite below them, fill
 * layers generate pixels from parameters, clipping restricts a layer to
 * the alpha of the nearest unclipped layer below, layer styles render
 * from the layer alpha, fill opacity excludes styles. */
export type Raw = { data: Buffer; width: number; height: number };
export async function rawPng(pngBase64: string): Promise<Raw> {
  const { data, info } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
export const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/**
 * Blend maths in encoded space on the 0..255 scale. The float
 * variant drops the display-range clamps so HDR values extrapolate
 * through the same formulas the preview uses (linear dodge adds
 * past white, multiply scales a highlight, subtract goes below
 * black); division guards stay, so burn/dodge/divide by a
 * non-positive source keep their 8-bit answers.
 */
export function blendChannel(mode: BlendMode, b: number, s: number, float = false): number {
  switch (mode) {
    case 'multiply':
      return (b * s) / 255;
    case 'screen':
      return 255 - ((255 - b) * (255 - s)) / 255;
    case 'darken':
      return Math.min(b, s);
    case 'lighten':
      return Math.max(b, s);
    case 'color-burn':
      return s <= 0
        ? 0
        : 255 - (float ? ((255 - b) * 255) / s : Math.min(255, ((255 - b) * 255) / s));
    case 'linear-burn':
      return float ? b + s - 255 : Math.max(0, b + s - 255);
    case 'color-dodge':
      return s >= 255 ? 255 : float ? (b * 255) / (255 - s) : Math.min(255, (b * 255) / (255 - s));
    case 'linear-dodge':
      return float ? b + s : Math.min(255, b + s);
    case 'overlay':
      return b < 128 ? (2 * b * s) / 255 : 255 - (2 * (255 - b) * (255 - s)) / 255;
    case 'soft-light': {
      // PDF soft-light formula (Photoshop reference), not Pegtop approx.
      const bf = b / 255,
        sf = s / 255;
      const d = bf <= 0.25 ? ((16 * bf - 12) * bf + 4) * bf : Math.sqrt(bf);
      return 255 * (sf <= 0.5 ? bf - (1 - 2 * sf) * bf * (1 - bf) : bf + (2 * sf - 1) * (d - bf));
    }
    case 'hard-light':
      return s < 128 ? (2 * b * s) / 255 : 255 - (2 * (255 - b) * (255 - s)) / 255;
    case 'vivid-light':
      return s < 128
        ? blendChannel('color-burn', b, 2 * s, float)
        : blendChannel('color-dodge', b, 2 * s - 255, float);
    case 'linear-light':
      return s < 128
        ? blendChannel('linear-burn', b, 2 * s, float)
        : blendChannel('linear-dodge', b, 2 * s - 255, float);
    case 'pin-light':
      return s < 128 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 255);
    case 'hard-mix':
      return blendChannel('vivid-light', b, s, float) < 128 ? 0 : 255;
    case 'difference':
      return Math.abs(b - s);
    case 'exclusion':
      return b + s - (2 * b * s) / 255;
    case 'subtract':
      return float ? b - s : Math.max(0, b - s);
    case 'divide':
      return s <= 0 ? 255 : float ? (b * 255) / s : Math.min(255, (b * 255) / s);
    default:
      return s;
  }
}
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s,
    p = 2 * l - q;
  const f = (t: number) => {
    t = ((t % 1) + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
export function blendPixelMode(
  mode: BlendMode,
  dst: number[],
  src: number[],
  float = false,
): number[] {
  if (mode === 'darker-color' || mode === 'lighter-color') {
    const lum = (c: number[]) => 0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]!;
    return (mode === 'darker-color') === lum(src) < lum(dst) ? src : dst;
  }
  if (mode === 'hue' || mode === 'saturation' || mode === 'color' || mode === 'luminosity') {
    // HSL is defined on the display cube: float inputs clamp into it
    // for these modes, so an HDR pixel blends by its displayed hue
    // instead of dividing by a negative saturation denominator.
    const clampIn = (v: number) => (float ? Math.max(0, Math.min(255, v)) : v);
    const [dh, ds, dl] = rgbToHsl(clampIn(dst[0]!), clampIn(dst[1]!), clampIn(dst[2]!));
    const [sh, ss, sl] = rgbToHsl(clampIn(src[0]!), clampIn(src[1]!), clampIn(src[2]!));
    if (mode === 'hue') return hslToRgb(sh, ds, dl);
    if (mode === 'saturation') return hslToRgb(dh, ss, dl);
    if (mode === 'color') return hslToRgb(sh, ss, dl);
    return hslToRgb(dh, ds, sl);
  }
  return [0, 1, 2].map((c) => blendChannel(mode, dst[c]!, src[c]!, float));
}

/** Composite src over dst (both doc-sized raw), honouring blend + alpha scale. */
export function compositeOver(
  dst: Raw,
  src: Raw,
  mode: BlendMode,
  alphaScale: number,
  clipAlpha?: Buffer,
) {
  for (let i = 0, p = 0; i < dst.data.length; i += 4, p++) {
    let sa = (src.data[i + 3]! / 255) * alphaScale;
    if (clipAlpha) sa *= clipAlpha[p]! / 255;
    if (mode === 'dissolve') {
      // Deterministic hash dither so exports are reproducible.
      const hash = ((p * 2654435761) >>> 0) / 4294967296;
      sa = hash < sa ? 1 : 0;
    }
    if (sa <= 0) continue;
    const da = dst.data[i + 3]! / 255;
    if (mode === 'clear') {
      // Painting/fill only in Photoshop: erase alpha, keep colour.
      dst.data[i + 3] = clamp255(da * (1 - sa) * 255);
      continue;
    }
    if (mode === 'behind') {
      // Paint only where dst is transparent: result is dst over src.
      const outA2 = da + sa * (1 - da);
      if (outA2 <= 0) continue;
      for (let c = 0; c < 3; c++)
        dst.data[i + c] = clamp255(
          (dst.data[i + c]! * da + src.data[i + c]! * sa * (1 - da)) / outA2,
        );
      dst.data[i + 3] = clamp255(outA2 * 255);
      continue;
    }
    const outA = sa + da * (1 - sa);
    const blended = blendPixelMode(
      mode,
      [dst.data[i]!, dst.data[i + 1]!, dst.data[i + 2]!],
      [src.data[i]!, src.data[i + 1]!, src.data[i + 2]!],
    );
    for (let c = 0; c < 3; c++) {
      const srcC = da > 0 ? blended[c]! : src.data[i + c]!;
      dst.data[i + c] = clamp255(
        (srcC * sa + dst.data[i + c]! * da * (1 - sa)) / Math.max(outA, 0.0001),
      );
    }
    dst.data[i + 3] = clamp255(outA * 255);
  }
}

/**
 * Adjustment maths in encoded space on the 0..255 scale. The float
 * variant drops the display-range clamp so HDR values keep their
 * headroom through the same formulas (exposure gains past white,
 * invert goes below black, posterize steps above white); bounds
 * that define the adjustment itself (levels input range, HSL cube,
 * curve endpoints) stay.
 */
/**
 * Radius (px) of the spatial mask an adjustment needs, 0 when the
 * adjustment is purely per-pixel. Shadows/Highlights blur their
 * tone masks; HDR local adaptation blurs luminance into the base
 * layer of a base/detail decomposition.
 */
export function adjustmentSpatialRadius(type: AdjustmentType, params: AdjustmentParams): number {
  if (type === 'shadows-highlights')
    return Math.max(0, params.shadowRadius ?? 30, params.highlightRadius ?? 30);
  if (type === 'hdr-toning' && (params.hdrMethod ?? 'local-adaptation') === 'local-adaptation')
    return Math.max(0, params.hdrRadius ?? 30);
  return 0;
}

/**
 * Separable box blur of a luminance plane (edge-clamped), three
 * passes approximating a Gaussian of the given radius. Values stay
 * on the encoded 0..255 scale and may exceed it for HDR masters.
 */
export function blurredLuminance(
  luminance: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  const r = Math.max(0, Math.round(radius));
  if (r === 0 || width === 0 || height === 0) return Float32Array.from(luminance);
  let src = Float32Array.from(luminance);
  for (let pass = 0; pass < 3; pass++) {
    const horiz = new Float32Array(src.length);
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += src[y * width + Math.min(width - 1, Math.max(0, x))]!;
      for (let x = 0; x < width; x++) {
        horiz[y * width + x] = sum / (2 * r + 1);
        const outX = Math.max(0, x - r);
        const inX = Math.min(width - 1, x + r + 1);
        sum += src[y * width + inX]! - src[y * width + outX]!;
      }
    }
    const vert = new Float32Array(src.length);
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += horiz[Math.min(height - 1, Math.max(0, y)) * width + x]!;
      for (let y = 0; y < height; y++) {
        vert[y * width + x] = sum / (2 * r + 1);
        const outY = Math.max(0, y - r);
        const inY = Math.min(height - 1, y + r + 1);
        sum += horiz[inY * width + x]! - horiz[outY * width + x]!;
      }
    }
    src = vert;
  }
  return src;
}

export function applyAdjustmentPixel(
  type: AdjustmentType,
  params: AdjustmentParams,
  r: number,
  g: number,
  b: number,
  float = false,
  localGray?: number,
): [number, number, number] {
  const clamp = float ? (v: number) => v : clamp255;
  const gray = 0.299 * r + 0.587 * g + 0.114 * b;
  switch (type) {
    case 'invert':
      return [255 - r, 255 - g, 255 - b];
    case 'posterize': {
      const n = Math.max(2, params.levels ?? 4);
      const q = (v: number) => clamp((Math.round((v / 255) * (n - 1)) / (n - 1)) * 255);
      return [q(r), q(g), q(b)];
    }
    case 'threshold': {
      const v = gray >= (params.threshold ?? 128) ? 255 : 0;
      return [v, v, v];
    }
    case 'black-white': {
      const v = clamp(gray + (params.brightness ?? 0) * 255);
      const tint = params.color;
      return tint
        ? [clamp((v + tint.r) / 2), clamp((v + tint.g) / 2), clamp((v + tint.b) / 2)]
        : [v, v, v];
    }
    case 'levels': {
      const ib = params.inputBlack ?? 0,
        iw = Math.max(ib + 1, params.inputWhite ?? 255);
      const ob = params.outputBlack ?? 0,
        ow = params.outputWhite ?? 255;
      const gamma = params.gamma ?? 1;
      const f = (v: number) =>
        clamp(ob + (ow - ob) * Math.max(0, Math.min(1, (v - ib) / (iw - ib))) ** (1 / gamma));
      return [f(r), f(g), f(b)];
    }
    case 'curves': {
      const pts = [
        ...(params.curvePoints ?? [
          { x: 0, y: 0 },
          { x: 255, y: 255 },
        ]),
      ].sort((a, c) => a.x - c.x);
      const f = (v: number) => {
        for (let i = 1; i < pts.length; i++) {
          if (v <= pts[i]!.x) {
            const a = pts[i - 1]!,
              c = pts[i]!;
            const t = c.x === a.x ? 0 : (v - a.x) / (c.x - a.x);
            return clamp(a.y + (c.y - a.y) * t);
          }
        }
        return clamp(pts[pts.length - 1]!.y);
      };
      return [f(r), f(g), f(b)];
    }
    case 'exposure': {
      const mul = 2 ** (params.exposure ?? 0);
      const f = (v: number) =>
        clamp(
          255 * Math.max(0, (v / 255) * mul + (params.offset ?? 0)) ** (1 / (params.gamma ?? 1)),
        );
      return [f(r), f(g), f(b)];
    }
    case 'gradient-map': {
      const a = params.colorA ?? { r: 0, g: 0, b: 0 };
      const c = params.colorB ?? { r: 255, g: 255, b: 255 };
      const t = params.reverse ? 1 - gray / 255 : gray / 255;
      return [
        clamp(a.r + (c.r - a.r) * t),
        clamp(a.g + (c.g - a.g) * t),
        clamp(a.b + (c.b - a.b) * t),
      ];
    }
    case 'photo-filter': {
      const color = params.color ?? { r: 255, g: 160, b: 60 };
      const d = (params.density ?? 0.25) * 0.5;
      return [
        clamp(r * (1 - d) + color.r * d * (r / 128)),
        clamp(g * (1 - d) + color.g * d * (g / 128)),
        clamp(b * (1 - d) + color.b * d * (b / 128)),
      ];
    }
    case 'channel-mixer': {
      const m = params.mixer ?? [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
      return [0, 1, 2].map((row) => clamp(m[row]![0]! * r + m[row]![1]! * g + m[row]![2]! * b)) as [
        number,
        number,
        number,
      ];
    }
    case 'color-balance': {
      const shift = (range: number[] | undefined, weight: number) =>
        [0, 1, 2].map((c) => (range?.[c] ?? 0) * weight * 127);
      const sw = Math.max(0, 1 - gray / 128),
        hw = Math.max(0, gray / 128 - 1);
      const mw = 1 - Math.abs(gray / 128 - 1);
      const s = shift(params.shadows, sw),
        m = shift(params.midtones, mw),
        h = shift(params.highlights, hw);
      return [
        clamp(r + s[0]! + m[0]! + h[0]!),
        clamp(g + s[1]! + m[1]! + h[1]!),
        clamp(b + s[2]! + m[2]! + h[2]!),
      ];
    }
    case 'vibrance': {
      const amount = (params.vibrance ?? 0) + (params.saturation ?? 0);
      const max = Math.max(r, g, b),
        avg = (r + g + b) / 3;
      const boost = 1 + amount * (1 - Math.abs(max - avg) / 255);
      return [
        clamp(avg + (r - avg) * boost),
        clamp(avg + (g - avg) * boost),
        clamp(avg + (b - avg) * boost),
      ];
    }
    case 'hue-saturation': {
      const [h, s, l] = rgbToHsl(clamp255(r), clamp255(g), clamp255(b));
      const out = hslToRgb(
        h + (params.hue ?? 0) / 360,
        Math.max(0, Math.min(1, s * (1 + (params.saturation ?? 0)))),
        Math.max(0, Math.min(1, l + (params.lightness ?? 0))),
      );
      return [clamp(out[0]), clamp(out[1]), clamp(out[2])];
    }
    case 'desaturate': {
      const v = clamp((Math.max(r, g, b) + Math.min(r, g, b)) / 2);
      return [v, v, v];
    }
    case 'color-lookup': {
      const grade = params.lutGrade ?? 'identity';
      const t = (params.density ?? 1) as number;
      const graded: [number, number, number] =
        grade === 'warm'
          ? [clamp(r * 1.08 + 8), g, clamp(b * 0.88)]
          : grade === 'cool'
            ? [clamp(r * 0.9), g, clamp(b * 1.1 + 8)]
            : grade === 'mono'
              ? [clamp(gray), clamp(gray), clamp(gray)]
              : grade === 'contrast'
                ? ([r, g, b].map((v) => clamp((v - 128) * 1.25 + 128)) as [number, number, number])
                : [r, g, b];
      return graded.map((v, c) =>
        clamp([r, g, b][c]! + (v - [r, g, b][c]!) * Math.max(0, Math.min(1, t))),
      ) as [number, number, number];
    }
    case 'selective-color': {
      const cmyk = params.selectiveCmyk ?? [0, 0, 0, 0];
      const [h, s2, l] = rgbToHsl(clamp255(r), clamp255(g), clamp255(b));
      const ranges: Record<string, number> = {
        reds: 0,
        yellows: 1 / 6,
        greens: 1 / 3,
        cyans: 0.5,
        blues: 2 / 3,
        magentas: 5 / 6,
      };
      const range = params.selectiveRange ?? 'reds';
      let weight: number;
      if (range === 'whites') weight = Math.max(0, (l - 0.75) * 4);
      else if (range === 'blacks') weight = Math.max(0, (0.25 - l) * 4);
      else if (range === 'neutrals') weight = 1 - Math.abs(l - 0.5) * 2;
      else {
        const d = Math.min(Math.abs(h - ranges[range]!), 1 - Math.abs(h - ranges[range]!));
        weight = Math.max(0, 1 - d * 6) * Math.min(1, s2 * 2);
      }
      const rel = params.selectiveRelative ?? true;
      const adj = (v: number, amt: number) =>
        clamp(rel ? v + (255 - v) * amt * weight : v + 255 * amt * weight);
      const k = (cmyk[3] ?? 0) * weight;
      return [
        clamp(adj(r, -(cmyk[0] ?? 0)) * (1 - Math.max(0, k))),
        clamp(adj(g, -(cmyk[1] ?? 0)) * (1 - Math.max(0, k))),
        clamp(adj(b, -(cmyk[2] ?? 0)) * (1 - Math.max(0, k))),
      ];
    }
    case 'shadows-highlights': {
      // Tone masks read the radius-blurred luminance when the
      // compositor supplies it, so a dark pixel inside a bright
      // region is not lifted like one inside a dark region (the
      // radius control); per-pixel callers fall back to own gray.
      const maskGray = localGray ?? gray;
      const shadowTone = Math.max(0.01, (params.shadowTone ?? 50) / 100);
      const highlightTone = Math.max(0.01, (params.highlightTone ?? 50) / 100);
      const t = maskGray / 255;
      const shadowMask = Math.max(0, Math.min(1, 1 - t / shadowTone)) ** 2;
      const highlightMask = Math.max(0, Math.min(1, 1 - (1 - t) / highlightTone)) ** 2;
      const sh = (params.shadowAmount ?? 0.35) * shadowMask;
      const hi = (params.highlightAmount ?? 0.35) * highlightMask;
      let out: [number, number, number] = [r, g, b].map((v) =>
        clamp(v + (255 - v) * sh * 0.5 - v * hi * 0.5),
      ) as [number, number, number];
      const correction = (params.colourCorrection ?? 0) / 100;
      if (correction !== 0) {
        const avg = (out[0] + out[1] + out[2]) / 3;
        const boost = 1 + correction * Math.max(shadowMask, highlightMask);
        out = out.map((v) => clamp(avg + (v - avg) * boost)) as [number, number, number];
      }
      const midtone = (params.midtoneContrast ?? 0) / 100;
      if (midtone !== 0)
        out = out.map((v) => {
          const t = v / 255;
          return clamp(v + midtone * 255 * (t * t * (3 - 2 * t) - t));
        }) as [number, number, number];
      const blackClip = ((params.blackClip ?? 0) / 100) * 255;
      const whiteClip = 255 - ((params.whiteClip ?? 0) / 100) * 255;
      if (blackClip > 0 || whiteClip < 255)
        out = out.map((v) =>
          clamp(((v - blackClip) / Math.max(1, whiteClip - blackClip)) * 255),
        ) as [number, number, number];
      return out;
    }
    case 'hdr-toning': {
      const method = params.hdrMethod ?? 'local-adaptation';
      const scaleTo = (targetGray: number): [number, number, number] => {
        const ratio = gray > 0.001 ? targetGray / gray : 1;
        return [clamp(r * ratio), clamp(g * ratio), clamp(b * ratio)];
      };
      let out: [number, number, number];
      switch (method) {
        case 'exposure-gamma': {
          const mul = 2 ** (params.exposure ?? 0);
          const gamma = Math.max(0.01, params.gamma ?? 1);
          out = [r, g, b].map((v) => clamp(255 * Math.max(0, (v / 255) * mul) ** (1 / gamma))) as [
            number,
            number,
            number,
          ];
          break;
        }
        case 'highlight-compression': {
          // Reinhard shoulder on luminance, colour ratios preserved;
          // HDR highlights roll off instead of clipping.
          const t = Math.max(0, gray / 255);
          const shoulder = t <= 0.5 ? t : 0.5 + 0.5 * (1 - Math.exp(-(t - 0.5) * 2));
          out = scaleTo(shoulder * 255);
          break;
        }
        case 'equalize-histogram': {
          const cdf = params.equalizeCdf;
          if (!cdf || cdf.length < 2) {
            out = [r, g, b];
            break;
          }
          const idx = Math.max(
            0,
            Math.min(cdf.length - 1, Math.round((gray / 255) * (cdf.length - 1))),
          );
          out = scaleTo((cdf[idx] ?? gray / 255) * 255);
          break;
        }
        case 'curve': {
          const pts = [
            ...(params.curvePoints ?? [
              { x: 0, y: 0 },
              { x: 255, y: 255 },
            ]),
          ].sort((a, b2) => a.x - b2.x);
          const evalCurve = (x: number): number => {
            if (pts.length === 0) return x;
            if (x <= pts[0]!.x) {
              // Extrapolate below black with the first segment slope.
              const slope =
                pts.length > 1 && pts[1]!.x > pts[0]!.x
                  ? (pts[1]!.y - pts[0]!.y) / (pts[1]!.x - pts[0]!.x)
                  : 1;
              return pts[0]!.y + (x - pts[0]!.x) * slope;
            }
            for (let i = 0; i < pts.length - 1; i++) {
              const a = pts[i]!;
              const b2 = pts[i + 1]!;
              if (x >= a.x && x <= b2.x)
                return b2.x === a.x ? a.y : a.y + ((x - a.x) / (b2.x - a.x)) * (b2.y - a.y);
            }
            const last = pts[pts.length - 1]!;
            const prev = pts[pts.length - 2] ?? { x: last.x - 1, y: last.y - 1 };
            const slope = last.x > prev.x ? (last.y - prev.y) / (last.x - prev.x) : 1;
            return last.y + (x - last.x) * slope;
          };
          out = scaleTo(evalCurve(gray));
          break;
        }
        default: {
          // Local adaptation: base = radius-blurred luminance,
          // detail = own luminance minus base. The base is tone
          // mapped (strength = sigmoid steepness, shadow/highlight
          // lift/pull the base ends), detail is re-added scaled by
          // the detail control, so local contrast survives the
          // global compression. Legacy density/vibrance params map
          // onto strength/detail when the new controls are absent.
          const strength = Math.max(
            0,
            Math.min(
              1,
              params.hdrStrength !== undefined ? params.hdrStrength / 100 : (params.density ?? 0.5),
            ),
          );
          const detailAmt = Math.max(
            0,
            Math.min(
              2,
              params.hdrDetail !== undefined ? params.hdrDetail / 50 : (params.vibrance ?? 0.5) * 2,
            ),
          );
          const base = localGray ?? gray;
          const detail = gray - base;
          const mapped = 255 / (1 + Math.exp(-((base - 128) / Math.max(8, 96 - strength * 72))));
          let tonedBase = base + (mapped - base) * strength;
          const shadowAmt = (params.hdrShadow ?? 0) / 100;
          const highlightAmt = (params.hdrHighlight ?? 0) / 100;
          tonedBase += shadowAmt * Math.max(0, 1 - tonedBase / 128) * 64;
          tonedBase -= highlightAmt * Math.max(0, tonedBase / 128 - 1) * 64;
          out = scaleTo(tonedBase + detail * detailAmt);
          break;
        }
      }
      const vib =
        params.vibrance !== undefined && params.hdrDetail !== undefined ? params.vibrance : 0;
      const sat = params.saturation ?? 0;
      if (vib !== 0 || sat !== 0) {
        const avg = (out[0] + out[1] + out[2]) / 3;
        const max = Math.max(...out);
        const boost = 1 + sat + vib * (1 - Math.abs(max - avg) / 255);
        out = out.map((v) => clamp(avg + (v - avg) * boost)) as [number, number, number];
      }
      return out;
    }
    case 'match-color': {
      const mean = params.matchMean ?? [128, 128, 128];
      const std = params.matchStd ?? [64, 64, 64];
      const srcMean = params.color
        ? [params.color.r, params.color.g, params.color.b]
        : [128, 128, 128];
      const fade = params.density ?? 0;
      return [r, g, b].map((v, c) => {
        const matched = mean[c]! + (v - srcMean[c]!) * (std[c]! / 64);
        return clamp(v + (matched - v) * (1 - Math.max(0, Math.min(1, fade))));
      }) as [number, number, number];
    }
    case 'replace-color': {
      const from = params.replaceFrom ?? { r: 255, g: 0, b: 0 };
      const to = params.replaceTo ?? { r: 0, g: 0, b: 255 };
      const fuzz = Math.max(1, params.fuzziness ?? 40);
      const dist = Math.hypot(r - from.r, g - from.g, b - from.b);
      const w = Math.max(0, 1 - dist / (fuzz * 2));
      const lumRatio = gray / Math.max(1, 0.299 * from.r + 0.587 * from.g + 0.114 * from.b);
      return [
        clamp(r + (Math.min(255, to.r * lumRatio) - r) * w),
        clamp(g + (Math.min(255, to.g * lumRatio) - g) * w),
        clamp(b + (Math.min(255, to.b * lumRatio) - b) * w),
      ];
    }
    case 'equalize': {
      const cdf = params.equalizeCdf;
      if (!cdf || cdf.length < 2) return [r, g, b];
      const f = (v: number) =>
        clamp(
          (cdf[Math.min(cdf.length - 1, Math.round((v / 255) * (cdf.length - 1)))] ?? v / 255) *
            255,
        );
      return [f(r), f(g), f(b)];
    }
    case 'variations': {
      const amt = (params.density ?? 0.25) * 64;
      const [h, s2, l] = rgbToHsl(clamp255(r), clamp255(g), clamp255(b));
      switch (params.variation ?? 'lighter') {
        case 'more-red':
          return [clamp(r + amt), clamp(g - amt / 2), clamp(b - amt / 2)];
        case 'more-green':
          return [clamp(r - amt / 2), clamp(g + amt), clamp(b - amt / 2)];
        case 'more-blue':
          return [clamp(r - amt / 2), clamp(g - amt / 2), clamp(b + amt)];
        case 'more-cyan':
          return [clamp(r - amt), clamp(g + amt / 2), clamp(b + amt / 2)];
        case 'more-magenta':
          return [clamp(r + amt / 2), clamp(g - amt), clamp(b + amt / 2)];
        case 'more-yellow':
          return [clamp(r + amt / 2), clamp(g + amt / 2), clamp(b - amt)];
        case 'darker':
          return [clamp(r - amt), clamp(g - amt), clamp(b - amt)];
        case 'more-saturated': {
          const o = hslToRgb(h, Math.min(1, s2 + 0.2), l);
          return [clamp(o[0]), clamp(o[1]), clamp(o[2])];
        }
        case 'less-saturated': {
          const o = hslToRgb(h, Math.max(0, s2 - 0.2), l);
          return [clamp(o[0]), clamp(o[1]), clamp(o[2])];
        }
        default:
          return [clamp(r + amt), clamp(g + amt), clamp(b + amt)];
      }
    }
    default: {
      // brightness-contrast
      const brightness = (params.brightness ?? 0) * 255;
      const contrast = params.contrast ?? 0;
      const factor = (259 * (contrast * 255 + 255)) / (255 * (259 - contrast * 255));
      const f = (v: number) => clamp(factor * (v + brightness - 128) + 128);
      return [f(r), f(g), f(b)];
    }
  }
}

export const ADJUSTMENT_TYPES: AdjustmentType[] = [
  'brightness-contrast',
  'levels',
  'curves',
  'exposure',
  'vibrance',
  'hue-saturation',
  'color-balance',
  'black-white',
  'photo-filter',
  'channel-mixer',
  'color-lookup',
  'invert',
  'posterize',
  'threshold',
  'gradient-map',
  'selective-color',
  'shadows-highlights',
  'hdr-toning',
  'desaturate',
  'match-color',
  'replace-color',
  'equalize',
  'variations',
];

/** Single-pixel composite for verification matrices (§34): src over dst. */
export function compositePixel(
  mode: BlendMode,
  dst: [number, number, number, number],
  src: [number, number, number, number],
  alphaScale = 1,
): [number, number, number, number] {
  const raw: Raw = { data: Buffer.from(dst), width: 1, height: 1 };
  compositeOver(raw, { data: Buffer.from(src), width: 1, height: 1 }, mode, alphaScale);
  return [raw.data[0]!, raw.data[1]!, raw.data[2]!, raw.data[3]!];
}

export async function blurredSilhouette(
  alpha: Buffer,
  width: number,
  height: number,
  color: RgbLike,
  dx: number,
  dy: number,
  blur: number,
  spread = 0,
): Promise<Raw> {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = x - dx,
        sy = y - dy;
      let a = 0;
      const r = Math.max(0, Math.round(spread));
      for (let oy = -r; oy <= r; oy++)
        for (let ox = -r; ox <= r; ox++) {
          const px = sx + ox,
            py = sy + oy;
          if (px >= 0 && py >= 0 && px < width && py < height)
            a = Math.max(a, alpha[py * width + px]!);
        }
      const i = (y * width + x) * 4;
      data[i] = color.r;
      data[i + 1] = color.g;
      data[i + 2] = color.b;
      data[i + 3] = a;
    }
  if (blur > 0.3) {
    const blurred = await sharp(data, { raw: { width, height, channels: 4 } })
      .blur(Math.min(100, blur))
      .ensureAlpha()
      .raw()
      .toBuffer();
    return { data: blurred, width, height };
  }
  return { data, width, height };
}
