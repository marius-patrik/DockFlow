import { gradientStopColor } from './gradient-stop-color';
import { gradientVector } from './gradient-vector';
import type { GradientAnnotator, GradientBounds } from './gradients';
import type { GradientPaint, Swatch, Vec } from './model';

export function gradientAnnotator(
  paint: GradientPaint,
  bounds: GradientBounds,
  swatches: Swatch[] = [],
): GradientAnnotator {
  const { start, end } = gradientVector(paint, bounds);
  const at = (t: number): Vec => ({
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
  });
  const sorted = [...paint.stops].sort((a, b) => a.offset - b.offset);
  return {
    start,
    end,
    stops: sorted.map((s, index) => ({
      index,
      point: at(s.offset),
      color: gradientStopColor(s, swatches),
      offset: s.offset,
    })),
    midpoints: sorted.slice(0, -1).map((s, index) => {
      const next = sorted[index + 1] ?? s;
      const mid = s.midpoint ?? 0.5;
      return { index, point: at(s.offset + (next.offset - s.offset) * mid), midpoint: mid };
    }),
    focal: paint.focal
      ? { x: bounds.x + paint.focal.x * bounds.width, y: bounds.y + paint.focal.y * bounds.height }
      : undefined,
  };
}
