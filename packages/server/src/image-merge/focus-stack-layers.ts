import type { ImageLayer } from '../image-core';
import { clamp, clamp255, decodeLayer, encodePng, luma } from '../image-raw';
import { alignShift } from './align-shift';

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
