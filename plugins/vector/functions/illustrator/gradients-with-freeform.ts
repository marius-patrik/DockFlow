import type { GradientPaint } from './model';

export const withFreeform = (
  paint: GradientPaint,
  freeform: NonNullable<GradientPaint['freeform']>,
): GradientPaint => ({
  ...paint,
  gradientType: 'freeform',
  freeform,
});
