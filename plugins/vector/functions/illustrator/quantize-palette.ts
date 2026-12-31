import type { Rgb } from './trace';

/** Deterministic median-cut quantisation over opaque pixels. */
export function quantizePalette(pixels: Rgb[], count: number): Rgb[] {
  if (pixels.length === 0) return [];
  let boxes: Rgb[][] = [pixels];
  while (boxes.length < count) {
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255;
        let hi = 0;
        for (const p of box) {
          const value = p[c] ?? 0;
          if (value < lo) lo = value;
          if (value > hi) hi = value;
        }
        if (hi - lo > bestRange) {
          bestRange = hi - lo;
          best = i;
          bestChannel = c;
        }
      }
    });
    const bestBox = boxes[best];
    if (best < 0 || bestRange === 0 || !bestBox) break;
    const box = [...bestBox].sort((a, b) => (a[bestChannel] ?? 0) - (b[bestChannel] ?? 0));
    const mid = Math.floor(box.length / 2);
    boxes = [...boxes.slice(0, best), box.slice(0, mid), box.slice(mid), ...boxes.slice(best + 1)];
  }
  return boxes
    .filter((box) => box.length > 0)
    .map((box) => {
      const sum: Rgb = [0, 0, 0];
      for (const p of box) {
        sum[0] += p[0];
        sum[1] += p[1];
        sum[2] += p[2];
      }
      return [sum[0] / box.length, sum[1] / box.length, sum[2] / box.length] as Rgb;
    });
}
