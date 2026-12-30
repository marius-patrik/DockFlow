import type { ImageLayer } from '../image-core';
import { clonePixels, loadLayerPixels, quantizer } from '../image-depth';
import { clamp01, gaussianKernel, sampleBilinear, separable } from './part-01';
import type { RetouchStroke } from './part-02';
import { filterRaw, localMean } from './part-02';

/**
 * Retouch stroke engine. Dabs are interpolated along the stroke like the
 * brush; each dab reads from the stroke-start snapshot (clone/heal/liquify)
 * or the evolving buffer (smudge/dodge/burn/sponge), respecting selection.
 */
export async function applyRetouchStroke(
  layer: ImageLayer,
  stroke: RetouchStroke,
  mask?: Float32Array | null,
): Promise<ImageLayer> {
  // Encoded float master when one exists, 8-bit preview otherwise:
  // clone/heal/liquify copy exact HDR values, dodge/burn/sponge run
  // unclamped, and untouched pixels keep their exact master values.
  const pixels = await loadLayerPixels(layer);
  const { width: w, height: h } = pixels;
  const snapshot = clonePixels(pixels.data);
  const data = pixels.data;
  const q = quantizer(data);
  const radius = Math.max(0.5, stroke.size / 2);
  const strength = clamp01(stroke.strength);
  const first = stroke.points[0] ?? { x: 0, y: 0 };
  const offset = stroke.source
    ? { x: stroke.source.x - first.x, y: stroke.source.y - first.y }
    : { x: radius * 3, y: 0 };
  const blurred =
    stroke.tool === 'blur' ? separable(snapshot, w, h, gaussianKernel(radius / 2)) : null;
  const sharpened =
    stroke.tool === 'sharpen'
      ? filterRaw(snapshot, w, h, 'unsharp-mask', { radius: 2, amount: 1.5 })
      : null;
  const px = [0, 0, 0, 0];
  let smudgeCarry: number[] | null = null;

  const dab = (cx: number, cy: number, moveX: number, moveY: number) => {
    const healShift =
      stroke.tool === 'heal' || stroke.tool === 'spot-heal'
        ? (() => {
            const dest = localMean(snapshot, w, h, cx, cy, radius * 1.6);
            const srcMean =
              stroke.tool === 'heal'
                ? localMean(snapshot, w, h, cx + offset.x, cy + offset.y, radius * 1.6)
                : dest;
            return dest.map((v, c) => v - srcMean[c]!);
          })()
        : [0, 0, 0];
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(w - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(h - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d > 1) continue;
        const falloff =
          d <= stroke.hardness
            ? 1
            : 1 - (d - stroke.hardness) / Math.max(0.01, 1 - stroke.hardness);
        const a = falloff * strength * (mask ? mask[y * w + x]! : 1);
        if (a <= 0) continue;
        const i = (y * w + x) * 4;
        const blendTo = (r: number, g: number, b: number, alpha?: number) => {
          data[i] = q(data[i]! * (1 - a) + r * a);
          data[i + 1] = q(data[i + 1]! * (1 - a) + g * a);
          data[i + 2] = q(data[i + 2]! * (1 - a) + b * a);
          if (alpha !== undefined) data[i + 3] = q(data[i + 3]! * (1 - a) + alpha * a);
        };
        switch (stroke.tool) {
          case 'clone':
          case 'heal': {
            sampleBilinear(snapshot, w, h, x + offset.x, y + offset.y, px);
            blendTo(px[0]! + healShift[0]!, px[1]! + healShift[1]!, px[2]! + healShift[2]!, px[3]);
            break;
          }
          case 'spot-heal': {
            // Proximity match: mirror across the dab centre, colour-matched
            // to the surrounding ring (healShift is zero; ring mean used).
            sampleBilinear(snapshot, w, h, 2 * cx - x, 2 * cy - y, px);
            blendTo(px[0]!, px[1]!, px[2]!, px[3]);
            break;
          }
          case 'blur':
            blendTo(blurred![i]!, blurred![i + 1]!, blurred![i + 2]!);
            break;
          case 'sharpen':
            blendTo(sharpened![i]!, sharpened![i + 1]!, sharpened![i + 2]!);
            break;
          case 'smudge': {
            if (!smudgeCarry)
              smudgeCarry = [snapshot[i]!, snapshot[i + 1]!, snapshot[i + 2]!, snapshot[i + 3]!];
            blendTo(smudgeCarry[0]!, smudgeCarry[1]!, smudgeCarry[2]!, smudgeCarry[3]);
            for (let c = 0; c < 4; c++)
              smudgeCarry[c] = smudgeCarry[c]! * 0.92 + data[i + c]! * 0.08;
            break;
          }
          case 'dodge':
          case 'burn': {
            const lum = (0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!) / 255;
            const rangeWeight =
              stroke.range === 'shadows'
                ? (1 - lum) ** 2
                : stroke.range === 'highlights'
                  ? lum ** 2
                  : 1 - Math.abs(lum - 0.5) * 2;
            const exposure = a * rangeWeight * 0.5;
            for (let c = 0; c < 3; c++)
              data[i + c] =
                stroke.tool === 'dodge'
                  ? q(data[i + c]! + (255 - data[i + c]!) * exposure)
                  : q(data[i + c]! * (1 - exposure));
            break;
          }
          case 'sponge-saturate':
          case 'sponge-desaturate': {
            const gray = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
            const dir = stroke.tool === 'sponge-saturate' ? 1 : -1;
            for (let c = 0; c < 3; c++)
              data[i + c] = q(data[i + c]! + (data[i + c]! - gray) * dir * a * 0.8);
            break;
          }
          case 'liquify-forward':
          case 'liquify-twirl':
          case 'liquify-pucker':
          case 'liquify-bloat': {
            const dx = x - cx;
            const dy = y - cy;
            const fall = (1 - d * d) * strength;
            let sx = x;
            let sy = y;
            if (stroke.tool === 'liquify-forward') {
              sx = x - moveX * fall;
              sy = y - moveY * fall;
            } else if (stroke.tool === 'liquify-twirl') {
              const angle = fall * 0.6 * Math.sign(stroke.amount ?? 1);
              const cos = Math.cos(angle);
              const sin = Math.sin(angle);
              sx = cx + dx * cos - dy * sin;
              sy = cy + dx * sin + dy * cos;
            } else {
              const scale =
                stroke.tool === 'liquify-pucker' ? 1 + fall * 0.5 : Math.max(0.2, 1 - fall * 0.5);
              sx = cx + dx * scale;
              sy = cy + dy * scale;
            }
            sampleBilinear(snapshot, w, h, sx, sy, px);
            // Liquify replaces pixels outright inside the brush (no alpha blend).
            const mixA = Math.max(a, falloff * (mask ? mask[y * w + x]! : 1));
            data[i] = q(data[i]! * (1 - mixA) + px[0]! * mixA);
            data[i + 1] = q(data[i + 1]! * (1 - mixA) + px[1]! * mixA);
            data[i + 2] = q(data[i + 2]! * (1 - mixA) + px[2]! * mixA);
            data[i + 3] = q(data[i + 3]! * (1 - mixA) + px[3]! * mixA);
            break;
          }
          case 'red-eye': {
            const r = data[i]!;
            const g = data[i + 1]!;
            const b = data[i + 2]!;
            if (r > 80 && r > g * 1.4 && r > b * 1.4) {
              const target = (g + b) / 2;
              blendTo(target, g, b);
            }
            break;
          }
        }
      }
  };

  let prev = stroke.points[0];
  if (prev) dab(prev.x, prev.y, 0, 0);
  for (const point of stroke.points.slice(1)) {
    const dist = Math.hypot(point.x - prev!.x, point.y - prev!.y);
    const steps = Math.max(1, Math.floor(dist / Math.max(1, radius * 0.25)));
    for (let s = 1; s <= steps; s++)
      dab(
        prev!.x + ((point.x - prev!.x) * s) / steps,
        prev!.y + ((point.y - prev!.y) * s) / steps,
        (point.x - prev!.x) / steps,
        (point.y - prev!.y) / steps,
      );
    prev = point;
  }
  return { ...layer, ...(await pixels.commit(data)) };
}

/**
 * Content-aware fill: diffusion inpainting of the masked region.
 * Unknown pixels seed from the nearest known pixel (multi-source BFS),
 * then Gauss–Seidel Laplace sweeps relax them into a smooth continuation
 * of the boundary colours/texture gradient. Deterministic, server-side.
 */
export async function contentAwareFillLayer(
  layer: ImageLayer,
  mask: Float32Array,
): Promise<ImageLayer> {
  const pixels = await loadLayerPixels(layer);
  const { width: w, height: h } = pixels;
  const data = pixels.data;
  const q = quantizer(data);
  const unknown = new Uint8Array(w * h);
  let unknownCount = 0;
  for (let p = 0; p < w * h; p++)
    if (mask[p]! > 0.5) {
      unknown[p] = 1;
      unknownCount++;
    }
  if (!unknownCount || unknownCount === w * h) return layer;
  // BFS seed: nearest known colour.
  const queue: number[] = [];
  const seeded = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++)
    if (!unknown[p]) {
      seeded[p] = 1;
      queue.push(p);
    }
  for (let head = 0; head < queue.length; head++) {
    const p = queue[head]!;
    const x = p % w;
    const y = Math.floor(p / w);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const q = yy * w + xx;
      if (seeded[q]) continue;
      seeded[q] = 1;
      for (let c = 0; c < 4; c++) data[q * 4 + c] = data[p * 4 + c]!;
      queue.push(q);
    }
  }
  // Laplace relaxation; sweeps scale with region size, capped for latency.
  const sweeps = Math.max(20, Math.min(400, Math.round(Math.sqrt(unknownCount) * 4)));
  for (let sweep = 0; sweep < sweeps; sweep++) {
    const forward = sweep % 2 === 0;
    for (let yi = 0; yi < h; yi++) {
      const y = forward ? yi : h - 1 - yi;
      for (let xi = 0; xi < w; xi++) {
        const x = forward ? xi : w - 1 - xi;
        const p = y * w + x;
        if (!unknown[p]) continue;
        const i = p * 4;
        let n = 0;
        const acc = [0, 0, 0, 0];
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = (yy * w + xx) * 4;
          for (let c = 0; c < 4; c++) acc[c]! += data[j + c]!;
          n++;
        }
        if (n) for (let c = 0; c < 4; c++) data[i + c] = q(acc[c]! / n);
      }
    }
  }
  return { ...layer, ...(await pixels.commit(data)) };
}

/**
 * Patch tool: copy pixels from an offset source into the selection with
 * healing colour matching (destination boundary mean vs source mean),
 * feathered by the selection mask. Without an offset it is content-aware.
 */
export async function patchLayer(
  layer: ImageLayer,
  mask: Float32Array,
  offset: { x: number; y: number } | null,
  transparent = false,
): Promise<ImageLayer> {
  if (!offset) return contentAwareFillLayer(layer, mask);
  const pixels = await loadLayerPixels(layer);
  const { width: w, height: h } = pixels;
  const snapshot = clonePixels(pixels.data);
  const data = pixels.data;
  const q = quantizer(data);
  // Colour match from selection centroid means.
  let cx = 0;
  let cy = 0;
  let n = 0;
  for (let p = 0; p < w * h; p++)
    if (mask[p]! > 0.5) {
      cx += p % w;
      cy += Math.floor(p / w);
      n++;
    }
  if (!n) return layer;
  cx /= n;
  cy /= n;
  const destMean = localMean(snapshot, w, h, cx, cy, Math.sqrt(n) * 1.2);
  const srcMean = localMean(snapshot, w, h, cx + offset.x, cy + offset.y, Math.sqrt(n) * 1.2);
  const shift = transparent ? [0, 0, 0] : destMean.map((v, c) => v - srcMean[c]!);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = mask[y * w + x]!;
      if (a <= 0) continue;
      sampleBilinear(snapshot, w, h, x + offset.x, y + offset.y, px);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++)
        data[i + c] = q(data[i + c]! * (1 - a) + (px[c]! + shift[c]!) * a);
      data[i + 3] = q(data[i + 3]! * (1 - a) + px[3]! * a);
    }
  return { ...layer, ...(await pixels.commit(data)) };
}
