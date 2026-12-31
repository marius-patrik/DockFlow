import { defaultFreeform } from './default-freeform';
import { withFreeform } from './gradients-with-freeform';
import type { GradientPaint } from './model';

export function deleteFreeformPoint(paint: GradientPaint, pointId: string): GradientPaint {
  const ff = defaultFreeform(paint);
  return withFreeform(paint, {
    ...ff,
    points: ff.points.filter((p) => p.id !== pointId),
    lines: ff.lines
      .map((line) => ({ ...line, stops: line.stops.filter((p) => p.id !== pointId) }))
      .filter((line) => line.stops.length >= 2),
  });
}
