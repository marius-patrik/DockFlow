import { defaultFreeform } from './default-freeform';
import { clamp01 } from './gradients-clamp01';
import { withFreeform } from './gradients-with-freeform';
import { type FreeformPoint, type GradientPaint, newId } from './model';

export function addFreeformLine(
  paint: GradientPaint,
  stops: Partial<FreeformPoint>[],
): GradientPaint {
  const ff = defaultFreeform(paint);
  const lineStops = stops.map((s, i) => ({
    id: s.id ?? newId('ff'),
    x: clamp01(s.x ?? i / Math.max(1, stops.length - 1)),
    y: clamp01(s.y ?? 0.5),
    color: s.color ?? '#4f8ff7',
    opacity: clamp01(s.opacity ?? 1),
    swatchId: s.swatchId,
  }));
  if (lineStops.length < 2) return paint;
  return withFreeform(paint, {
    ...ff,
    mode: 'lines',
    lines: [...ff.lines, { id: newId('ff-line'), stops: lineStops }].slice(0, 32),
  });
}
