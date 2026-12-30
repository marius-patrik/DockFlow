import type { GradientPaint } from './model';

export function defaultGradientPaint(): GradientPaint {
  return {
    type: 'gradient',
    gradientType: 'linear',
    angle: 0,
    aspectRatio: 1,
    stops: [
      { offset: 0, color: '#000000', opacity: 1 },
      { offset: 1, color: '#ffffff', opacity: 1 },
    ],
  };
}
