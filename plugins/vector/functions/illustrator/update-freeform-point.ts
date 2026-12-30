import { defaultFreeform } from './default-freeform';
import { clamp01 } from './gradients-clamp01';
import { withFreeform } from './gradients-with-freeform';
import type { FreeformPoint, GradientPaint } from './model';

export function updateFreeformPoint(
  paint: GradientPaint,
  pointId: string,
  patch: Partial<FreeformPoint>,
): GradientPaint {
  const ff = defaultFreeform(paint);
  const apply = (p: FreeformPoint): FreeformPoint =>
    p.id === pointId
      ? {
          ...p,
          ...patch,
          x: clamp01(patch.x ?? p.x),
          y: clamp01(patch.y ?? p.y),
          opacity: clamp01(patch.opacity ?? p.opacity),
        }
      : p;
  return withFreeform(paint, {
    ...ff,
    points: ff.points.map(apply),
    lines: ff.lines.map((line) => ({ ...line, stops: line.stops.map(apply) })),
  });
}
