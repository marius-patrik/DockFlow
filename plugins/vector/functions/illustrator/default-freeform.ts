import { type GradientPaint, newId } from './model';

// --- Freeform --------------------------------------------------------------
export function defaultFreeform(paint: GradientPaint): NonNullable<GradientPaint['freeform']> {
  if (paint.freeform && (paint.freeform.points.length > 0 || paint.freeform.lines.length > 0))
    return paint.freeform;
  const [a, b] = [paint.stops[0], paint.stops[paint.stops.length - 1]];
  return {
    mode: 'points',
    spread: 50,
    points: [
      {
        id: newId('ff'),
        x: 0.2,
        y: 0.5,
        color: a?.color ?? '#000000',
        opacity: a?.opacity ?? 1,
        swatchId: a?.swatchId,
      },
      {
        id: newId('ff'),
        x: 0.8,
        y: 0.5,
        color: b?.color ?? '#ffffff',
        opacity: b?.opacity ?? 1,
        swatchId: b?.swatchId,
      },
    ],
    lines: [],
  };
}
