import type { PageImage, PageImageDiff } from './verification';

/**
 * Visual diff core: server PDF page vs Word PDF page pixels.
 * A pixel differs when any channel moves beyond `channelTolerance`
 * (anti-aliasing noise); the page passes when the differing ratio
 * stays within `maxDifferingRatio`.
 */
export function diffPageImages(
  a: PageImage,
  b: PageImage,
  options: { channelTolerance?: number; maxDifferingRatio?: number } = {},
): PageImageDiff {
  const channelTolerance = options.channelTolerance ?? 16;
  const maxDifferingRatio = options.maxDifferingRatio ?? 0.01;
  const sameDimensions = a.width === b.width && a.height === b.height;
  const totalPixels = Math.min(a.width * a.height, b.width * b.height);
  let differingPixels = 0;
  let absoluteError = 0;
  for (let pixel = 0; pixel < totalPixels; pixel += 1) {
    let differs = false;
    for (let channel = 0; channel < 4; channel += 1) {
      const delta = Math.abs(
        (a.rgba[pixel * 4 + channel] ?? 0) - (b.rgba[pixel * 4 + channel] ?? 0),
      );
      absoluteError += delta;
      if (delta > channelTolerance) differs = true;
    }
    if (differs) differingPixels += 1;
  }
  const differingRatio = totalPixels === 0 ? 0 : differingPixels / totalPixels;
  return {
    sameDimensions,
    totalPixels,
    differingPixels,
    differingRatio,
    meanAbsoluteError: totalPixels === 0 ? 0 : absoluteError / (totalPixels * 4),
    pass: sameDimensions && differingRatio <= maxDifferingRatio,
  };
}
