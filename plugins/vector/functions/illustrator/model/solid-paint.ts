import type { Paint } from './model-types';

export const solidPaint = (color: string): Extract<Paint, { type: 'solid' }> => ({
  type: 'solid',
  color,
});
