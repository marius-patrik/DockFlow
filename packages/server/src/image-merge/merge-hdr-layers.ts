import type { ImageLayer } from '../image-core';
import { floatTiff } from '../image-hdr';
import { clamp, clamp255, decodeLayer, encodePng, finishPipeline, luma, s100 } from '../image-raw';
import { alignShift } from './align-shift';
import type { HdrOptions } from './hdr-options';

/** Merge to HDR: exposure-weighted radiance + deghost + tonemapping. */
export async function mergeHdrLayers(
  layers: ImageLayer[],
  opts: HdrOptions = {},
): Promise<{
  pngBase64: string;
  /** Linear radiance master (32-bit float TIFF); png is its tonemapped preview. */
  floatTiffBase64: string;
  shifts: { dx: number; dy: number }[];
  dynamicRangeEv: number;
}> {
  if (layers.length < 2) throw new Error('HDR merge needs at least two layers');
  const decoded = await Promise.all(layers.map(decodeLayer));
  const { width: w, height: h } = decoded[0]!;
  const evs = opts.exposuresEv ?? decoded.map((_, i) => (i - (decoded.length - 1) / 2) * 2);
  const reference = decoded[Math.floor(decoded.length / 2)]!;
  const shifts = decoded.map((img, i) =>
    opts.align === false || i === Math.floor(decoded.length / 2)
      ? { dx: 0, dy: 0 }
      : alignShift(reference.data, img.data, w, h),
  );
  const radiance = new Float32Array(w * h * 3);
  const weights = new Float32Array(w * h);
  decoded.forEach((img, idx) => {
    const gain = 2 ** -(evs[idx] ?? 0);
    const { dx, dy } = shifts[idx]!;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const mx = clamp(x + dx, 0, w - 1);
        const my = clamp(y + dy, 0, h - 1);
        const mi = (my * w + mx) * 4;
        const p = y * w + x;
        if (!img.data[mi + 3]) continue;
        const lum = luma(img.data[mi]!, img.data[mi + 1]!, img.data[mi + 2]!) / 255;
        let weight = Math.max(0.001, 1 - Math.abs(lum - 0.5) * 2) ** 2;
        if (opts.deghost !== false && img !== reference) {
          const ri = p * 4;
          const refLum =
            luma(reference.data[ri]!, reference.data[ri + 1]!, reference.data[ri + 2]!) / 255;
          const expected = clamp(
            refLum * 2 ** ((evs[idx] ?? 0) - (evs[Math.floor(decoded.length / 2)] ?? 0)),
            0,
            1,
          );
          const deviation = Math.abs(lum - expected);
          if (deviation > 0.25) weight *= Math.max(0.01, 1 - (deviation - 0.25) * 3);
        }
        weights[p] = weights[p]! + weight;
        for (let c = 0; c < 3; c++)
          radiance[p * 3 + c] =
            radiance[p * 3 + c]! + weight * (img.data[mi + c]! / 255) ** 2.2 * gain;
      }
  });
  let minLum = Number.POSITIVE_INFINITY;
  let maxLum = 0;
  const toned = new Float32Array(w * h * 4);
  const exposureGain = 2 ** clamp(opts.exposure ?? 0, -5, 5);
  const gamma = clamp(opts.gamma ?? 1, 0.2, 3);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const inv = weights[p] ? 1 / weights[p]! : 0;
    const r = radiance[p * 3]! * inv;
    const g = radiance[p * 3 + 1]! * inv;
    const b = radiance[p * 3 + 2]! * inv;
    const lum = luma(r, g, b);
    if (lum > 0) {
      minLum = Math.min(minLum, lum);
      maxLum = Math.max(maxLum, lum);
    }
    const mapped = (v: number) => {
      let x = (v * exposureGain) / (1 + v * exposureGain);
      x = x ** (1 / (2.2 * gamma));
      x += s100(opts.shadow) * 0.2 * (1 - x) ** 2 * x * 4 * 0.25;
      x += s100(opts.highlight) * 0.2 * x ** 2 * (1 - x) * 4 * 0.25;
      return clamp(x, 0, 1) * 255;
    };
    toned[i] = mapped(r);
    toned[i + 1] = mapped(g);
    toned[i + 2] = mapped(b);
    toned[i + 3] = 255;
  }
  const finished = finishPipeline(toned, w, h, {
    clarity: opts.detail ?? 20,
    vibrance: opts.vibrance ?? 15,
    saturation: opts.saturation ?? 0,
  });
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < out.length; i++) out[i] = clamp255(finished[i]!);
  const master = new Float32Array(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    const inv = weights[p] ? 1 / weights[p]! : 0;
    for (let c = 0; c < 3; c++) master[p * 4 + c] = radiance[p * 3 + c]! * inv;
    master[p * 4 + 3] = 1;
  }
  return {
    pngBase64: await encodePng(out, w, h),
    floatTiffBase64: floatTiff(w, h, master).toString('base64'),
    shifts,
    dynamicRangeEv:
      Math.max(...evs) -
      Math.min(...evs) +
      (minLum > 0 && maxLum > minLum ? Math.log2(maxLum / minLum) : 0),
  };
}
