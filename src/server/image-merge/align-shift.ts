import { luma } from '../image-raw';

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
