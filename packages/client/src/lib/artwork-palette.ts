import type { ArtworkPalette } from '@dockflow/plugin-music/functions/music-visualizer';

function rgbToHex(r: number, g: number, b: number): string {
  const part = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/**
 * Palette from raw RGBA pixels (artwork downscaled by the caller):
 * dominant = most common quantised colour, vibrant = most saturated
 * reasonably-common colour, muted = average. Transparent and near
 * black/white pixels are skipped for dominant/vibrant.
 */
export function artworkPalette(pixels: ArrayLike<number>): ArtworkPalette | null {
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  let total = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3] ?? 255;
    if (alpha < 128) continue;
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    totalR += r;
    totalG += g;
    totalB += b;
    total++;
    const lightness = (Math.max(r, g, b) + Math.min(r, g, b)) / 2 / 255;
    if (lightness < 0.04 || lightness > 0.96) continue;
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0 };
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count++;
    buckets.set(key, bucket);
  }
  if (!total || !buckets.size) return null;
  const entries = [...buckets.values()].map((bucket) => ({
    r: bucket.r / bucket.count,
    g: bucket.g / bucket.count,
    b: bucket.b / bucket.count,
    count: bucket.count,
  }));
  const dominant = entries.reduce((best, entry) => (entry.count > best.count ? entry : best));
  const saturation = (entry: { r: number; g: number; b: number }) => {
    const max = Math.max(entry.r, entry.g, entry.b);
    const min = Math.min(entry.r, entry.g, entry.b);
    return max === 0 ? 0 : (max - min) / max;
  };
  const vibrant = entries
    .filter((entry) => entry.count >= total * 0.01)
    .reduce(
      (best, entry) =>
        saturation(entry) * Math.sqrt(entry.count) > saturation(best) * Math.sqrt(best.count)
          ? entry
          : best,
      dominant,
    );
  const luminance = (0.2126 * dominant.r + 0.7152 * dominant.g + 0.0722 * dominant.b) / 255;
  return {
    dominant: rgbToHex(dominant.r, dominant.g, dominant.b),
    vibrant: rgbToHex(vibrant.r, vibrant.g, vibrant.b),
    muted: rgbToHex(totalR / total, totalG / total, totalB / total),
    onDominant: luminance > 0.55 ? '#111111' : '#ffffff',
  };
}
