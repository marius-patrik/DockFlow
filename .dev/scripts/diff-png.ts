import type { PngImage, VisualDiff } from './visual-regression';

export function diffPng(baseline: PngImage, current: PngImage): VisualDiff {
  if (baseline.width !== current.width || baseline.height !== current.height)
    throw new Error(
      `size mismatch: baseline ${baseline.width}x${baseline.height}, current ${current.width}x${current.height}`,
    );
  let changed = 0;
  let maxDelta = 0;
  let minX = baseline.width;
  let minY = baseline.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < baseline.height; y++) {
    for (let x = 0; x < baseline.width; x++) {
      const i = (y * baseline.width + x) * 4;
      let delta = 0;
      for (let c = 0; c < 4; c++)
        delta = Math.max(delta, Math.abs((baseline.data[i + c] ?? 0) - (current.data[i + c] ?? 0)));
      if (delta > maxDelta) maxDelta = delta;
      if (delta > 0) {
        changed++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const total = baseline.width * baseline.height;
  return {
    width: baseline.width,
    height: baseline.height,
    changedPixels: changed,
    totalPixels: total,
    changedRatio: total ? changed / total : 0,
    maxChannelDelta: maxDelta,
    bounds:
      changed === 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}
