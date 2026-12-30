import type { GradientPaint } from './model';

export function reverseGradient(paint: GradientPaint): GradientPaint {
  const stops = [...paint.stops]
    .reverse()
    .map((s) => ({ ...s, offset: 1 - s.offset, midpoint: s.midpoint ? 1 - s.midpoint : undefined }))
    .sort((a, b) => a.offset - b.offset);
  const vector = paint.vector
    ? { x1: paint.vector.x2, y1: paint.vector.y2, x2: paint.vector.x1, y2: paint.vector.y1 }
    : undefined;
  return { ...paint, stops, vector, angle: (paint.angle + 180) % 360 };
}
