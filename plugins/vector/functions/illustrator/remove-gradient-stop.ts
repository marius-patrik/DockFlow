import type { GradientPaint } from './model';

export function removeGradientStop(paint: GradientPaint, index: number): GradientPaint {
  if (paint.stops.length <= 2 || index < 0 || index >= paint.stops.length) return paint;
  return { ...paint, stops: paint.stops.filter((_, i) => i !== index) };
}
