import type { FilterValue } from './types';

export const FILTER_FUNCTIONS: {
  fn: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}[] = [
  { fn: 'brightness', min: 0, max: 2, step: 0.05, unit: '' },
  { fn: 'contrast', min: 0, max: 2, step: 0.05, unit: '' },
  { fn: 'saturate', min: 0, max: 3, step: 0.05, unit: '' },
  { fn: 'opacity', min: 0, max: 1, step: 0.05, unit: '' },
  { fn: 'grayscale', min: 0, max: 1, step: 0.05, unit: '' },
  { fn: 'sepia', min: 0, max: 1, step: 0.05, unit: '' },
  { fn: 'invert', min: 0, max: 1, step: 0.05, unit: '' },
  { fn: 'blur', min: 0, max: 20, step: 0.5, unit: 'px' },
  { fn: 'hue-rotate', min: 0, max: 360, step: 1, unit: 'deg' },
];

/** Parse a single-function filter value; null for none/var()/chains. */
export function parseFilter(value: string): FilterValue | null {
  const match = value.trim().match(/^([\w-]+)\(\s*(-?[\d.]+)(px|deg|%)?\s*\)$/);
  if (!match) return null;
  if (!FILTER_FUNCTIONS.some((entry) => entry.fn === match[1])) return null;
  return { fn: match[1] ?? '', amount: Number.parseFloat(match[2] ?? ''), unit: match[3] ?? '' };
}
