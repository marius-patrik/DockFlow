import { defaultFreeform } from './default-freeform';
import { clamp01 } from './gradients-clamp01';
import { withFreeform } from './gradients-with-freeform';
import { type FreeformPoint, type GradientPaint, newId } from './model';

export function addFreeformPoint(
  paint: GradientPaint,
  point: Partial<FreeformPoint>,
): GradientPaint {
  const ff = defaultFreeform(paint);
  return withFreeform(paint, {
    ...ff,
    points: [
      ...ff.points,
      {
        id: point.id ?? newId('ff'),
        x: clamp01(point.x ?? 0.5),
        y: clamp01(point.y ?? 0.5),
        color: point.color ?? '#4f8ff7',
        opacity: clamp01(point.opacity ?? 1),
        swatchId: point.swatchId,
      },
    ].slice(0, 128),
  });
}
