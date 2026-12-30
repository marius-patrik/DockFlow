import type { BlendSpec } from './model';

export const defaultBlend = (): BlendSpec => ({
  spacing: 'specified-steps',
  steps: 5,
  distance: 24,
  orientation: 'page',
});
