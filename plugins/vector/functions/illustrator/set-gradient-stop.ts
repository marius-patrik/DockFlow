import { clamp01 } from './gradients-clamp01';
import type { GradientPaint, GradientStop } from './model';

export function setGradientStop(
  paint: GradientPaint,
  index: number,
  patch: Partial<GradientStop>,
): GradientPaint {
  const stops = paint.stops.map((s, i) =>
    i === index
      ? {
          ...s,
          ...patch,
          offset: patch.offset !== undefined ? clamp01(patch.offset) : s.offset,
          opacity: patch.opacity !== undefined ? clamp01(patch.opacity) : s.opacity,
          midpoint:
            patch.midpoint !== undefined
              ? Math.min(0.99, Math.max(0.01, patch.midpoint))
              : s.midpoint,
          tint: patch.tint !== undefined ? Math.min(100, Math.max(0, patch.tint)) : s.tint,
        }
      : s,
  );
  stops.sort((a, b) => a.offset - b.offset);
  return { ...paint, stops };
}
