import type { ImageLayer } from '../image-core';
import { floatTiff } from '../image-hdr';
import { clamp, clamp255, decodeLayer, encodePng, finishPipeline, luma, s100 } from '../image-raw';
import { hdrAcrSettings } from './hdr-acr-settings';
import { hdrAlignShift } from './hdr-align-shift';
import { hdrDeghostMask } from './hdr-deghost-mask';
import type { HdrOptions } from './hdr-options';
import { hdrSampleFrame } from './hdr-sample-frame';
import { applyHdrToningCurve } from './hdr-toning-curve';

/**
 * Merge to HDR Pro: exposure-invariant bracket alignment (median-
 * threshold bitmap, subpixel), radiance-consistency ghost removal
 * against a selectable reference frame, exposure-weighted radiance
 * merge and tonemapping. The float master is the merged radiance; the
 * PNG is its tonemapped preview.
 */
export async function mergeHdrLayers(
  layers: ImageLayer[],
  opts: HdrOptions = {},
): Promise<{
  pngBase64: string;
  /** Linear radiance master (32-bit float TIFF); png is its tonemapped preview. */
  floatTiffBase64: string;
  shifts: { dx: number; dy: number }[];
  /** Frame kept where ghosts were removed. */
  referenceIndex: number;
  /** Fraction of pixels where a non-reference frame was ghost-masked. */
  ghostFraction: number;
  dynamicRangeEv: number;
  /** Camera Raw seed settings for the complete-in-ACR handoff. */
  acrSettings: ReturnType<typeof hdrAcrSettings>;
}> {
  if (layers.length < 2) throw new Error('HDR merge needs at least two layers');
  if (opts.exposuresEv && opts.exposuresEv.length !== layers.length)
    throw new Error(
      `HDR merge exposures (${opts.exposuresEv.length}) must match layers (${layers.length})`,
    );
  const decoded = await Promise.all(layers.map(decodeLayer));
  const { width: w, height: h } = decoded[0]!;
  for (const [index, img] of decoded.entries())
    if (img.width !== w || img.height !== h)
      throw new Error(
        `HDR merge layers must share one size: layer 1 is ${w}x${h}, layer ${index + 1} is ${img.width}x${img.height}`,
      );
  const evs = opts.exposuresEv ?? decoded.map((_, i) => (i - (decoded.length - 1) / 2) * 2);
  if (evs.some((ev) => !Number.isFinite(ev)))
    throw new Error('HDR merge exposures must be finite EV values');
  const referenceIndex =
    opts.deghostReferenceIndex ??
    evs.reduce(
      (best, ev, i) => (Math.abs(ev) < Math.abs(evs[best]!) ? i : best),
      Math.floor(decoded.length / 2),
    );
  if (!Number.isInteger(referenceIndex) || referenceIndex < 0 || referenceIndex >= decoded.length)
    throw new Error(
      `HDR deghost reference ${referenceIndex} is outside the ${decoded.length} layers`,
    );
  const reference = decoded[referenceIndex]!;
  const maxShift = clamp(opts.alignMaxShift ?? 24, 0, 256);
  const shifts = decoded.map((img, i) =>
    opts.align === false || i === referenceIndex
      ? { dx: 0, dy: 0 }
      : hdrAlignShift(reference.data, img.data, w, h, maxShift),
  );
  const frames = decoded.map((img, i) =>
    hdrSampleFrame(img.data, w, h, shifts[i]!.dx, shifts[i]!.dy, evs[i]!),
  );
  const deghost = opts.deghost !== false;
  const amount = clamp(opts.deghostAmount ?? 100, 0, 100) / 100;
  const masks = frames.map((frame, i) =>
    deghost && i !== referenceIndex
      ? hdrDeghostMask(
          frames[referenceIndex]!.radianceLuma,
          frame.radianceLuma,
          frames[referenceIndex]!.evidence,
          frame.evidence,
          w,
          h,
          opts.deghostRadius ?? 4,
        )
      : null,
  );
  // Combined ghost mask: where any frame disagrees with the reference,
  // the reference is boosted so its pixels are what survives there even
  // when the reference itself is near-clipped and would otherwise lose
  // the weight vote to a well-exposed ghost.
  const combinedGhost = new Float32Array(w * h);
  for (const mask of masks)
    if (mask)
      for (let p = 0; p < w * h; p++) combinedGhost[p] = Math.max(combinedGhost[p]!, mask[p]!);
  let ghostPixels = 0;
  const radiance = new Float32Array(w * h * 3);
  const weights = new Float32Array(w * h);
  // Fallback where deghosting (or clipping) zeroed every weight: the
  // reference frame where it covers the pixel, else the best-exposed
  // covering frame — a ghost is better than a hole.
  const fallback = new Float32Array(w * h * 3);
  const fallbackScore = new Float32Array(w * h).fill(-1);
  frames.forEach((frame, idx) => {
    const mask = masks[idx];
    for (let p = 0; p < w * h; p++) {
      if (frame.alpha[p]! <= 0) continue;
      const baseWeight = Math.max(0.001, frame.reliable[p]!) * frame.alpha[p]!;
      const score = idx === referenceIndex ? baseWeight + 2 : baseWeight;
      if (score > fallbackScore[p]!) {
        fallbackScore[p] = score;
        for (let c = 0; c < 3; c++) fallback[p * 3 + c] = frame.radiance[p * 3 + c]!;
      }
      const ghost = mask?.[p] ?? 0;
      if (ghost > 0.5 && idx !== referenceIndex) {
        // Count each pixel once even if several frames ghost there.
        if (masks.every((m, j) => j >= idx || !m || m[p]! <= 0.5)) ghostPixels++;
      }
      const weight =
        idx === referenceIndex
          ? baseWeight * (1 + amount * combinedGhost[p]! * 20)
          : baseWeight * (1 - amount * ghost);
      if (weight <= 0) continue;
      weights[p] = weights[p]! + weight;
      for (let c = 0; c < 3; c++)
        radiance[p * 3 + c] = radiance[p * 3 + c]! + weight * frame.radiance[p * 3 + c]!;
    }
  });
  const master = new Float32Array(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    for (let c = 0; c < 3; c++)
      master[p * 4 + c] =
        weights[p]! > 0 ? radiance[p * 3 + c]! / weights[p]! : fallback[p * 3 + c]!;
    master[p * 4 + 3] = 1;
  }
  let minLum = Number.POSITIVE_INFINITY;
  let maxLum = 0;
  const toned = new Float32Array(w * h * 4);
  const exposureGain = 2 ** clamp(opts.exposure ?? 0, -5, 5);
  const gamma = clamp(opts.gamma ?? 1, 0.2, 3);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const r = master[i]!;
    const g = master[i + 1]!;
    const b = master[i + 2]!;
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
  applyHdrToningCurve(toned, opts.curvePoints);
  const finished = finishPipeline(toned, w, h, {
    clarity: opts.detail ?? 20,
    vibrance: opts.vibrance ?? 15,
    saturation: opts.saturation ?? 0,
  });
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < out.length; i++) out[i] = clamp255(finished[i]!);
  return {
    pngBase64: await encodePng(out, w, h),
    floatTiffBase64: floatTiff(w, h, master).toString('base64'),
    shifts: shifts.map(({ dx, dy }) => ({ dx, dy })),
    referenceIndex,
    ghostFraction: w * h ? ghostPixels / (w * h) : 0,
    dynamicRangeEv:
      Math.max(...evs) -
      Math.min(...evs) +
      (minLum > 0 && maxLum > minLum ? Math.log2(maxLum / minLum) : 0),
    acrSettings: hdrAcrSettings(opts),
  };
}
