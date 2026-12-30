import { clamp, luma } from '../image-raw';

/**
 * Merge to HDR Pro toning curve: map the tonemapped preview's
 * luminance through the user's curve points (0..255 display scale)
 * and scale each channel by the luminance ratio, preserving colour
 * ratios. End segments extrapolate, so a curve drawn past white
 * keeps shaping HDR highlights instead of clamping at the last
 * point — the same contract as the HDR Toning curve method.
 * Invalid curves refuse by name; nothing is silently linearised.
 */
export function applyHdrToningCurve(
  toned: Float32Array,
  points: { x: number; y: number }[] | undefined,
): Float32Array {
  if (!points) return toned;
  if (points.length < 2 || points.length > 32)
    throw new Error(
      `HDR merge toning curve needs 2..32 points, got ${points.length} — stated, not faked.`,
    );
  const pts = [...points].sort((a, b) => a.x - b.x);
  for (const [index, point] of pts.entries()) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y))
      throw new Error(`HDR merge toning curve point ${index + 1} is not finite.`);
    if (point.x < 0 || point.x > 255 || point.y < -255 || point.y > 510)
      throw new Error(
        `HDR merge toning curve point ${index + 1} (${point.x}, ${point.y}) is outside ` +
          'x 0..255 / y -255..510.',
      );
    if (index > 0 && point.x <= pts[index - 1]!.x)
      throw new Error('HDR merge toning curve points must have strictly increasing x.');
  }
  const map = (gray: number): number => {
    if (gray <= pts[0]!.x) {
      const slope = (pts[1]!.y - pts[0]!.y) / (pts[1]!.x - pts[0]!.x);
      return pts[0]!.y + (gray - pts[0]!.x) * slope;
    }
    const last = pts[pts.length - 1]!;
    if (gray >= last.x) {
      const prev = pts[pts.length - 2]!;
      const slope = (last.y - prev.y) / (last.x - prev.x);
      return last.y + (gray - last.x) * slope;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      if (gray >= a.x && gray <= b.x) return a.y + ((gray - a.x) / (b.x - a.x)) * (b.y - a.y);
    }
    return gray;
  };
  for (let i = 0; i < toned.length; i += 4) {
    if (!toned[i + 3]) continue;
    const gray = luma(toned[i]!, toned[i + 1]!, toned[i + 2]!);
    const ratio = gray > 0.001 ? clamp(map(gray), -255, 510) / gray : 1;
    for (let c = 0; c < 3; c++) toned[i + c] = toned[i + c]! * ratio;
  }
  return toned;
}
