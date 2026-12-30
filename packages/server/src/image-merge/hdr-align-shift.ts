import { luma } from '../image-raw';

interface Level {
  width: number;
  height: number;
  /** Median-threshold bitmap: 1 above the frame median, 0 below. */
  bits: Uint8Array;
  /** 0 where luma sits within tolerance of the median (unreliable bit). */
  valid: Uint8Array;
}

function median(values: Float32Array): number {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function levelFromLuma(values: Float32Array, width: number, height: number): Level {
  const mid = median(values);
  // Ward's exclusion zone: pixels near the median flip bits under noise or
  // a small exposure change, so they vote for neither shift.
  const tolerance = Math.max(2, mid * 0.04);
  const bits = new Uint8Array(width * height);
  const valid = new Uint8Array(width * height);
  for (let i = 0; i < values.length; i++) {
    bits[i] = values[i]! > mid ? 1 : 0;
    valid[i] = Math.abs(values[i]! - mid) > tolerance ? 1 : 0;
  }
  return { width, height, bits, valid };
}

function downsample(values: Float32Array, width: number, height: number) {
  const nextWidth = Math.max(1, Math.floor(width / 2));
  const nextHeight = Math.max(1, Math.floor(height / 2));
  const next = new Float32Array(nextWidth * nextHeight);
  for (let y = 0; y < nextHeight; y++)
    for (let x = 0; x < nextWidth; x++) {
      const i = y * 2 * width + x * 2;
      next[y * nextWidth + x] =
        (values[i]! + values[i + 1]! + values[i + width]! + values[i + width + 1]!) / 4;
    }
  return { values: next, width: nextWidth, height: nextHeight };
}

function pyramid(data: Buffer, width: number, height: number): Level[] {
  let values = new Float32Array(width * height);
  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    values[p] = data[i + 3] ? luma(data[i]!, data[i + 1]!, data[i + 2]!) : 0;
  }
  const levels = [levelFromLuma(values, width, height)];
  let w = width;
  let h = height;
  while (Math.min(w, h) > 32 && levels.length < 6) {
    const next = downsample(values, w, h);
    values = next.values;
    w = next.width;
    h = next.height;
    levels.push(levelFromLuma(values, w, h));
  }
  return levels;
}

/** Mismatch fraction of the moving bitmap sampled at (x+dx, y+dy). */
function mismatch(reference: Level, moving: Level, dx: number, dy: number): number {
  let bad = 0;
  let count = 0;
  const { width: w, height: h } = reference;
  for (let y = 0; y < h; y++) {
    const my = y + dy;
    if (my < 0 || my >= h) continue;
    for (let x = 0; x < w; x++) {
      const mx = x + dx;
      if (mx < 0 || mx >= w) continue;
      const ri = y * w + x;
      const mi = my * w + mx;
      if (!reference.valid[ri] || !moving.valid[mi]) continue;
      count++;
      if (reference.bits[ri] !== moving.bits[mi]) bad++;
    }
  }
  // Shifts that keep almost no overlap must not win on a handful of pixels.
  if (count < w * h * 0.25) return 1;
  return bad / count;
}

function parabolic(before: number, centre: number, after: number): number {
  const denominator = before - 2 * centre + after;
  if (denominator <= 0) return 0;
  const offset = (0.5 * (before - after)) / denominator;
  return Math.max(-0.5, Math.min(0.5, offset));
}

/**
 * Exposure-invariant bracket alignment (Ward median-threshold bitmap,
 * coarse-to-fine pyramid). Raw-luma SSD is biased by the exposure gap
 * between bracket frames; the median bitmap is not, because a global
 * exposure change preserves which side of the median a pixel sits on.
 * Returns the (subpixel-refined) sample offset that registers `moving`
 * onto `reference`: reference(x, y) ≈ moving(x + dx, y + dy).
 */
export function hdrAlignShift(
  reference: Buffer,
  moving: Buffer,
  width: number,
  height: number,
  maxShift = 24,
): { dx: number; dy: number; error: number } {
  const limit = Math.max(
    0,
    Math.min(Math.floor(maxShift), Math.floor(Math.min(width, height) / 2)),
  );
  if (limit === 0 || width < 4 || height < 4) return { dx: 0, dy: 0, error: 0 };
  const refLevels = pyramid(reference, width, height);
  const movLevels = pyramid(moving, width, height);
  let dx = 0;
  let dy = 0;
  for (let level = refLevels.length - 1; level >= 0; level--) {
    const scale = 2 ** level;
    const range = level === refLevels.length - 1 ? Math.ceil(limit / scale) : 2;
    const centreX = Math.round(dx / scale);
    const centreY = Math.round(dy / scale);
    let best = { dx: centreX, dy: centreY, error: Number.POSITIVE_INFINITY };
    for (let cy = centreY - range; cy <= centreY + range; cy++)
      for (let cx = centreX - range; cx <= centreX + range; cx++) {
        if (Math.abs(cx * scale) > limit + scale || Math.abs(cy * scale) > limit + scale) continue;
        const error = mismatch(refLevels[level]!, movLevels[level]!, cx, cy);
        // Prefer the smaller shift on ties (flat/solid frames align at 0).
        const tieBreak = Math.abs(cx) + Math.abs(cy) < Math.abs(best.dx) + Math.abs(best.dy);
        if (error < best.error - 1e-9 || (Math.abs(error - best.error) <= 1e-9 && tieBreak))
          best = { dx: cx, dy: cy, error };
      }
    dx = best.dx * scale;
    dy = best.dy * scale;
    if (level === 0) {
      const fine = refLevels[0]!;
      const movFine = movLevels[0]!;
      const subX = parabolic(
        mismatch(fine, movFine, dx - 1, dy),
        best.error,
        mismatch(fine, movFine, dx + 1, dy),
      );
      const subY = parabolic(
        mismatch(fine, movFine, dx, dy - 1),
        best.error,
        mismatch(fine, movFine, dx, dy + 1),
      );
      return {
        dx: Math.max(-limit, Math.min(limit, dx + subX)),
        dy: Math.max(-limit, Math.min(limit, dy + subY)),
        error: best.error,
      };
    }
  }
  return { dx, dy, error: 0 };
}
