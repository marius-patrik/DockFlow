import type { WidthPoint } from '../model';

/** Width at position t from width points (smooth interpolation). */
export function widthAt(
  points: WidthPoint[] | undefined,
  t: number,
  fallback: number,
): { left: number; right: number } {
  if (!points || points.length === 0) return { left: fallback / 2, right: fallback / 2 };
  const sorted = [...points].sort((a, b) => a.position - b.position);
  const sides = (p: WidthPoint) => ({
    left: p.leftWidth ?? p.width / 2,
    right: p.rightWidth ?? p.width / 2,
  });
  const firstStop = sorted[0];
  const lastStop = sorted[sorted.length - 1];
  if (!firstStop || !lastStop) return { left: fallback / 2, right: fallback / 2 };
  if (t <= firstStop.position) return sides(firstStop);
  if (t >= lastStop.position) return sides(lastStop);
  for (let i = 1; i < sorted.length; i++) {
    const b = sorted[i];
    if (b && t <= b.position) {
      const a = sorted[i - 1] ?? firstStop;
      const span = b.position - a.position || 1;
      const raw = (t - a.position) / span;
      const smooth = raw * raw * (3 - 2 * raw);
      const sa = sides(a);
      const sb = sides(b);
      return {
        left: sa.left + (sb.left - sa.left) * smooth,
        right: sa.right + (sb.right - sa.right) * smooth,
      };
    }
  }
  return sides(lastStop);
}
