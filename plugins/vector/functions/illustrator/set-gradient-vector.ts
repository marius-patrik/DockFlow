import type { GradientPaint } from './model';

export function setGradientVector(
  paint: GradientPaint,
  vector: { x1: number; y1: number; x2: number; y2: number },
): GradientPaint {
  const angle =
    ((Math.atan2(vector.y2 - vector.y1, vector.x2 - vector.x1) * 180) / Math.PI + 360) % 360;
  return { ...paint, vector, angle };
}
