import type { ImageLayer } from '../image-core';
import { clamp, clamp255, decodeLayer, encodePng, luma } from '../image-raw';

/** Photomerge: align overlapping frames, feather-blend, fill transparent. */
export async function photomergeLayers(
  layers: ImageLayer[],
  opts: {
    layout?:
      | 'auto'
      | 'perspective'
      | 'cylindrical'
      | 'spherical'
      | 'collage'
      | 'reposition'
      | undefined;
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
