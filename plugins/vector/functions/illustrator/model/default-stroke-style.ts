import type { StrokeStyle } from './model-types';

export const defaultStrokeStyle = (weight = 1.5): StrokeStyle => ({
  weight,
  cap: 'butt',
  join: 'miter',
  miterLimit: 4,
  dash: [],
  dashOffset: 0,
  align: 'center',
  arrowStart: 'none',
  arrowEnd: 'none',
  arrowScale: 1,
});
