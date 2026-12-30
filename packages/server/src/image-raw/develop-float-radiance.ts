import type { CurvePoint, RawMask, RawSettings } from './part-01';
import { clamp, clamp255, s100, tonePipeline, warpGeometry } from './part-01';
import { applyHealSpots, applyRedEyeSpots, finishPipeline, rawMaskAlpha } from './part-02';

/**
 * Camera Raw develop from a linear float radiance master (the
 * Merge to HDR Pro complete-in-ACR source): exposure and the tone
 * sliders + point curves run in shoulder space x = v/(1+v) over
 * the unclamped radiance, so highlights far above white stay
 * recoverable by exposure/highlights instead of clipping at the
 * 8-bit preview the ordinary develop path starts from. Colour
 * stages (white balance, profile, mixer, grading, vibrance) then
 * run through the shared tone pipeline on the gamma-encoded
 * result with the already-applied tone controls zeroed, and
 * local-contrast/detail/effects through the shared finish
 * pipeline. The master itself is never modified.
 */
export function developFloatRadiance(
  radiance: Float32Array,
  w: number,
  h: number,
  settings: RawSettings,
  masks: RawMask[] = [],
): Buffer {
  const curveAt = (points: CurvePoint[] | undefined, x: number): number => {
    if (!points || points.length < 2) return x;
    const pts = [...points]
      .map((p) => ({ x: clamp(p.x, 0, 255) / 255, y: clamp(p.y, -255, 510) / 255 }))
      .sort((a, b) => a.x - b.x);
    if (x <= pts[0]!.x) {
      const slope = (pts[1]!.y - pts[0]!.y) / Math.max(1e-6, pts[1]!.x - pts[0]!.x);
      return pts[0]!.y + (x - pts[0]!.x) * slope;
    }
    const last = pts[pts.length - 1]!;
    if (x >= last.x) {
      const prev = pts[pts.length - 2]!;
      const slope = (last.y - prev.y) / Math.max(1e-6, last.x - prev.x);
      return last.y + (x - last.x) * slope;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      if (x >= a.x && x <= b.x) return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    }
    return x;
  };
  const toneX = (value: number, s: RawSettings): number => {
    let x = value;
    const lum = clamp(x, 0, 1);
    x += s100(s.shadows) * 0.35 * (1 - lum) ** 2 * lum;
    x += s100(s.highlights) * 0.35 * lum ** 2 * (1 - lum);
    x += s100(s.whites) * 0.25 * Math.max(0, lum - 0.6) ** 2 * 6.25;
    x += s100(s.blacks) * 0.25 * Math.max(0, 0.4 - lum) ** 2 * 6.25;
    x = (x - 0.5) * (1 + s100(s.contrast) * 0.9) + 0.5;
    x += s100(s.curveShadows) * 0.2 * Math.max(0, 0.25 - lum) * 4 * lum;
    x += s100(s.curveDarks) * 0.2 * Math.exp(-((lum - 0.35) ** 2) / 0.02) * 0.5;
    x += s100(s.curveLights) * 0.2 * Math.exp(-((lum - 0.65) ** 2) / 0.02) * 0.5;
    x += s100(s.curveHighlights) * 0.2 * Math.max(0, lum - 0.75) * 4 * (1 - lum);
    return x;
  };
  const render = (source: Float32Array, s: RawSettings): Float32Array => {
    const gain = 2 ** clamp(s.exposure ?? 0, -5, 5);
    const encoded = new Float32Array(w * h * 4);
    const channelCurves = [s.curveRed, s.curveGreen, s.curveBlue];
    for (let i = 0; i < encoded.length; i += 4) {
      const alpha = clamp(source[i + 3] ?? 1, 0, 1);
      encoded[i + 3] = alpha * 255;
      if (!alpha) continue;
      for (let c = 0; c < 3; c++) {
        const v = Math.max(0, (source[i + c] ?? 0) * gain);
        let x = v / (1 + v);
        x = toneX(x, s);
        x = curveAt(s.curvePoints, x);
        x = curveAt(channelCurves[c], x);
        encoded[i + c] = clamp(x, 0, 1) ** (1 / 2.2) * 255;
      }
    }
    const residual: RawSettings = {
      ...s,
      exposure: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      whites: 0,
      blacks: 0,
      curveShadows: 0,
      curveDarks: 0,
      curveLights: 0,
      curveHighlights: 0,
      curvePoints: undefined,
      curveRed: undefined,
      curveGreen: undefined,
      curveBlue: undefined,
    };
    return finishPipeline(tonePipeline(encoded, residual), w, h, s);
  };
  const straighten = settings.crop?.straighten;
  const effective = straighten
    ? {
        ...settings,
        geometry: { ...settings.geometry, rotate: (settings.geometry?.rotate ?? 0) + straighten },
      }
    : settings;
  const warped = warpGeometry(new Float32Array(radiance), w, h, effective);
  const out = render(warped, effective);
  if (masks.length) {
    const maskSource = render(warped, { ...effective, exposure: 0 });
    for (const mask of masks) {
      const alpha = rawMaskAlpha(mask, maskSource, w, h);
      const variant = render(warped, { ...effective, ...mask.settings });
      const mode = mask.mode ?? 'add';
      for (let p = 0, i = 0; p < w * h; p++, i += 4) {
        let a = alpha[p]!;
        if (mode === 'subtract') a = 1 - a;
        if (mode === 'intersect') a = a * a;
        if (a <= 0) continue;
        for (let c = 0; c < 3; c++) out[i + c] = out[i + c]! * (1 - a) + variant[i + c]! * a;
      }
    }
  }
  applyHealSpots(out, w, h, settings);
  applyRedEyeSpots(out, w, h, settings);
  const result = Buffer.alloc(w * h * 4);
  for (let i = 0; i < result.length; i += 4) {
    result[i] = clamp255(out[i]!);
    result[i + 1] = clamp255(out[i + 1]!);
    result[i + 2] = clamp255(out[i + 2]!);
    result[i + 3] = clamp255(out[i + 3]!);
  }
  return result;
}
