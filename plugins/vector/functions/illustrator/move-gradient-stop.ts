import { clamp01 } from './gradients-clamp01';
import type { GradientPaint } from './model';

export function moveGradientStop(
  paint: GradientPaint,
  index: number,
  offset: number,
): GradientPaint {
  const stops = paint.stops.map((s, i) => (i === index ? { ...s, offset: clamp01(offset) } : s));
  stops.sort((a, b) => a.offset - b.offset);
  return { ...paint, stops };
}
