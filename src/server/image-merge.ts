import sharp from 'sharp';
import type { ImageDocument, ImageLayer } from './image-core';
import { clamp, clamp255, decodeLayer, encodePng, finishPipeline, luma, s100 } from './image-raw';

/**
 * Image slice 7 merges: HDR Pro, Photomerge panorama, focus stacking and
 * image-stack statistics over aligned layers (docs/plans/photoshop-editor.md
 * §8 slice 7). Deterministic integer-shift alignment + feather/weighted
 * blending, server-side, auto-MCP via image.* procedures.
 */

/** Integer-shift alignment of `moving` onto `reference` (sampled luma SSD). */
export function alignShift(
  reference: Buffer,
  moving: Buffer,
  w: number,
  h: number,
  maxShift = 24,
): { dx: number; dy: number; error: number } {
  let best = { dx: 0, dy: 0, error: Number.POSITIVE_INFINITY };
  const step = Math.max(1, Math.floor(Math.min(w, h) / 64));
  for (let dy = -maxShift; dy <= maxShift; dy++)
    for (let dx = -maxShift; dx <= maxShift; dx++) {
      let sum = 0;
      let count = 0;
      for (let y = step; y < h - step; y += step)
        for (let x = step; x < w - step; x += step) {
          const mx = x + dx;
          const my = y + dy;
          if (mx < 0 || my < 0 || mx >= w || my >= h) continue;
          const ri = (y * w + x) * 4;
          const mi = (my * w + mx) * 4;
          if (!reference[ri + 3] || !moving[mi + 3]) continue;
          const diff =
            luma(reference[ri]!, reference[ri + 1]!, reference[ri + 2]!) -
            luma(moving[mi]!, moving[mi + 1]!, moving[mi + 2]!);
          sum += diff * diff;
          count++;
        }
      if (count && sum / count < best.error) best = { dx, dy, error: sum / count };
    }
  return best;
}

export interface HdrOptions {
  exposuresEv?: number[];
  align?: boolean;
  deghost?: boolean;
  exposure?: number;
  gamma?: number;
  detail?: number; // edge glow / local contrast
  shadow?: number;
  highlight?: number;
  vibrance?: number;
  saturation?: number;
  radius?: number;
}

/** Merge to HDR: exposure-weighted radiance + deghost + tonemapping. */
export async function mergeHdrLayers(
  layers: ImageLayer[],
  opts: HdrOptions = {},
): Promise<{ pngBase64: string; shifts: { dx: number; dy: number }[]; dynamicRangeEv: number }> {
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
  return {
    pngBase64: await encodePng(out, w, h),
    shifts,
    dynamicRangeEv:
      Math.max(...evs) -
      Math.min(...evs) +
      (minLum > 0 && maxLum > minLum ? Math.log2(maxLum / minLum) : 0),
  };
}

/** Photomerge: align overlapping frames, feather-blend, fill transparent. */
export async function photomergeLayers(
  layers: ImageLayer[],
  opts: {
    layout?: 'auto' | 'perspective' | 'cylindrical' | 'spherical' | 'collage' | 'reposition';
    direction?: 'horizontal' | 'vertical';
    blend?: boolean;
    vignetteRemoval?: boolean;
    contentAwareFill?: boolean;
  } = {},
): Promise<{
  pngBase64: string;
  width: number;
  height: number;
  offsets: { x: number; y: number }[];
}> {
  if (layers.length < 2) throw new Error('Photomerge needs at least two layers');
  const layout = opts.layout ?? 'auto';
  const horizontal = (opts.direction ?? 'horizontal') === 'horizontal';
  const decoded = await Promise.all(layers.map(decodeLayer));
  const offsets = [{ x: 0, y: 0 }];
  for (let idx = 1; idx < decoded.length; idx++) {
    const prev = decoded[idx - 1]!;
    const cur = decoded[idx]!;
    if (layout === 'collage') {
      offsets.push(
        horizontal
          ? { x: offsets[idx - 1]!.x + prev.width, y: 0 }
          : { x: 0, y: offsets[idx - 1]!.y + prev.height },
      );
      continue;
    }
    // Search the overlap offset minimising sampled luma difference.
    let best = { x: Math.round(prev.width * 0.6), y: 0, error: Number.POSITIVE_INFINITY };
    const step = Math.max(1, Math.floor(Math.min(prev.width, prev.height) / 48));
    const mainRange: [number, number] = horizontal
      ? [Math.round(prev.width * 0.25), Math.round(prev.width * 0.95)]
      : [Math.round(prev.height * 0.25), Math.round(prev.height * 0.95)];
    for (let main = mainRange[0]; main <= mainRange[1]; main += step)
      for (let cross = -24; cross <= 24; cross += step) {
        const ox = horizontal ? main : cross;
        const oy = horizontal ? cross : main;
        let sum = 0;
        let count = 0;
        for (let y = step; y < prev.height - step; y += step)
          for (let x = step; x < prev.width - step; x += step) {
            const cxp = x - ox;
            const cyp = y - oy;
            if (cxp < 0 || cyp < 0 || cxp >= cur.width || cyp >= cur.height) continue;
            const pi = (y * prev.width + x) * 4;
            const ci = (cyp * cur.width + cxp) * 4;
            if (!prev.data[pi + 3] || !cur.data[ci + 3]) continue;
            const diff =
              luma(prev.data[pi]!, prev.data[pi + 1]!, prev.data[pi + 2]!) -
              luma(cur.data[ci]!, cur.data[ci + 1]!, cur.data[ci + 2]!);
            sum += diff * diff;
            count++;
          }
        if (count > 20 && sum / count < best.error) best = { x: ox, y: oy, error: sum / count };
      }
    offsets.push({ x: offsets[idx - 1]!.x + best.x, y: offsets[idx - 1]!.y + best.y });
  }
  const minX = Math.min(...offsets.map((o) => o.x));
  const minY = Math.min(...offsets.map((o) => o.y));
  const width = Math.max(...decoded.map((d, i) => offsets[i]!.x + d.width)) - minX;
  const height = Math.max(...decoded.map((d, i) => offsets[i]!.y + d.height)) - minY;
  const accum = new Float32Array(width * height * 4);
  const weightSum = new Float32Array(width * height);
  decoded.forEach((img, idx) => {
    const ox = offsets[idx]!.x - minX;
    const oy = offsets[idx]!.y - minY;
    // Vignette removal: lift corners toward centre brightness.
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++) {
        const si = (y * img.width + x) * 4;
        if (!img.data[si + 3]) continue;
        let sx = x;
        let sy = y;
        if (layout === 'cylindrical' || layout === 'spherical') {
          const nx = (x / img.width - 0.5) * 2;
          sx = ((Math.atan(nx * 0.8) / Math.atan(0.8)) * 0.5 + 0.5) * img.width;
          if (layout === 'spherical') {
            const ny = (y / img.height - 0.5) * 2;
            sy = ((Math.atan(ny * 0.8) / Math.atan(0.8)) * 0.5 + 0.5) * img.height;
          }
        }
        const tx = clamp(Math.round(ox + sx), 0, width - 1);
        const ty = clamp(Math.round(oy + sy), 0, height - 1);
        const edgeDist = Math.min(x, y, img.width - 1 - x, img.height - 1 - y);
        const feather =
          opts.blend === false || layout === 'collage' ? 1 : clamp(edgeDist / 24, 0.05, 1);
        const nx = (x / img.width - 0.5) * 2;
        const ny = (y / img.height - 0.5) * 2;
        const gain = opts.vignetteRemoval ? 1 + 0.35 * (nx * nx + ny * ny) * 0.5 : 1;
        const p = ty * width + tx;
        weightSum[p] = weightSum[p]! + feather;
        for (let c = 0; c < 3; c++)
          accum[p * 4 + c] = accum[p * 4 + c]! + img.data[si + c]! * gain * feather;
        accum[p * 4 + 3] = 255;
      }
  });
  const out = Buffer.alloc(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    if (!weightSum[p]) continue;
    for (let c = 0; c < 3; c++) out[p * 4 + c] = clamp255(accum[p * 4 + c]! / weightSum[p]!);
    out[p * 4 + 3] = 255;
  }
  if (opts.contentAwareFill) {
    // Diffusion fill of transparent holes from known neighbours.
    for (let pass = 0; pass < Math.max(width, height); pass++) {
      let filled = 0;
      const next = Buffer.from(out);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          if (out[i + 3]) continue;
          let r = 0;
          let g = 0;
          let b = 0;
          let n = 0;
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
            const ni = (yy * width + xx) * 4;
            if (!out[ni + 3]) continue;
            r += out[ni]!;
            g += out[ni + 1]!;
            b += out[ni + 2]!;
            n++;
          }
          if (n) {
            next[i] = r / n;
            next[i + 1] = g / n;
            next[i + 2] = b / n;
            next[i + 3] = 255;
            filled++;
          }
        }
      next.copy(out);
      if (!filled) break;
    }
  }
  return { pngBase64: await encodePng(out, width, height), width, height, offsets };
}

/** Focus stacking: per-pixel sharpness (Laplacian) weighted blend. */
export async function focusStackLayers(
  layers: ImageLayer[],
  opts: { align?: boolean; seamless?: boolean } = {},
): Promise<{ pngBase64: string; shifts: { dx: number; dy: number }[] }> {
  if (layers.length < 2) throw new Error('Focus stack needs at least two layers');
  const decoded = await Promise.all(layers.map(decodeLayer));
  const { width: w, height: h } = decoded[0]!;
  const shifts = decoded.map((img, i) =>
    opts.align === false || i === 0
      ? { dx: 0, dy: 0 }
      : alignShift(decoded[0]!.data, img.data, w, h),
  );
  const sharpness = decoded.map((img, idx) => {
    const map = new Float32Array(w * h);
    const { dx, dy } = shifts[idx]!;
    const lumAt = (x: number, y: number) => {
      const mx = clamp(x + dx, 0, w - 1);
      const my = clamp(y + dy, 0, h - 1);
      const i = (my * w + mx) * 4;
      return luma(img.data[i]!, img.data[i + 1]!, img.data[i + 2]!);
    };
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++)
        map[y * w + x] =
          Math.abs(
            lumAt(x - 1, y) + lumAt(x + 1, y) + lumAt(x, y - 1) + lumAt(x, y + 1) - 4 * lumAt(x, y),
          ) + 0.01;
    return map;
  });
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      let total = 0;
      const weights = sharpness.map((map) => {
        const weight = opts.seamless === false ? map[p]! ** 4 : map[p]! ** 2;
        total += weight;
        return weight;
      });
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        decoded.forEach((img, idx) => {
          const mx = clamp(x + shifts[idx]!.dx, 0, w - 1);
          const my = clamp(y + shifts[idx]!.dy, 0, h - 1);
          sum += img.data[(my * w + mx) * 4 + c]! * (weights[idx]! / total);
        });
        out[i + c] = clamp255(sum);
      }
      out[i + 3] = 255;
    }
  return { pngBase64: await encodePng(out, w, h), shifts };
}

/** Image-stack statistics (mean/median/min/max/stddev) over aligned layers. */
export async function stackStatisticsLayers(
  layers: ImageLayer[],
  mode: 'mean' | 'median' | 'minimum' | 'maximum' | 'stddev' | 'range' | 'sum',
): Promise<{ pngBase64: string }> {
  if (!layers.length) throw new Error('Stack statistics need at least one layer');
  const decoded = await Promise.all(layers.map(decodeLayer));
  const { width: w, height: h } = decoded[0]!;
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h * 4; i += 4) {
    for (let c = 0; c < 3; c++) {
      const values = decoded.map((d) => d.data[i + c]!).sort((a, b) => a - b);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      let v = mean;
      if (mode === 'median') v = values[Math.floor(values.length / 2)]!;
      else if (mode === 'minimum') v = values[0]!;
      else if (mode === 'maximum') v = values[values.length - 1]!;
      else if (mode === 'range') v = values[values.length - 1]! - values[0]!;
      else if (mode === 'sum') v = values.reduce((a, b) => a + b, 0);
      else if (mode === 'stddev')
        v = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length) * 2;
      out[i + c] = clamp255(v);
    }
    out[i + 3] = 255;
  }
  return { pngBase64: await encodePng(out, w, h) };
}

/** Open a RAW/DNG file through sharp (libvips); honest error otherwise. */
export async function importRawImage(
  name: string,
  buffer: Buffer,
): Promise<{ doc: ImageDocument; format: string }> {
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw new Error(
      `Cannot decode ${name}: proprietary RAW demosaicing needs a RAW decoder dependency decision (docs/plans/photoshop-editor.md D-decisions); DNG/TIFF-based RAW opens today`,
    );
  }
  if (!meta.width || !meta.height) throw new Error(`Cannot decode ${name}: no image dimensions`);
  const png = await sharp(buffer).ensureAlpha().png().toBuffer();
  return {
    format: meta.format ?? 'raw',
    doc: {
      id: crypto.randomUUID(),
      name,
      width: meta.width,
      height: meta.height,
      updatedAt: new Date().toISOString(),
      bitDepth: 16,
      layers: [
        {
          id: crypto.randomUUID(),
          name: 'Camera Raw',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'smart',
          pngBase64: png.toString('base64'),
          rawSourcePngBase64: png.toString('base64'),
          rawSettings: { whiteBalance: 'as-shot', profile: 'color' },
          rawMasks: [],
        },
      ],
    },
  };
}
