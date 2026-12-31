import type { PngImage } from './visual-regression';

/** Fraction of pixels sharing the most common colour; ~1 = blank frame. */
export function dominantColourRatio(image: PngImage): number {
  const counts = new Map<number, number>();
  let best = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const key =
      ((image.data[i] ?? 0) << 24) |
      ((image.data[i + 1] ?? 0) << 16) |
      ((image.data[i + 2] ?? 0) << 8) |
      (image.data[i + 3] ?? 0);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (count > best) best = count;
  }
  const total = image.width * image.height;
  return total ? best / total : 1;
}
