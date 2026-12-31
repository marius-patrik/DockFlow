import type { GradientPaint } from './model';

/** Release mesh object back to a linear gradient (status-preserving). */
export function releaseMesh(paint: GradientPaint): GradientPaint {
  return { ...paint, gradientType: 'linear', mesh: undefined };
}
