import type { Swatch } from './model-types';

export const DEFAULT_SWATCHES: Swatch[] = (
  [
    ['Black', '#1c1c1e'],
    ['White', '#ffffff'],
    ['Red', '#e03131'],
    ['Orange', '#f08c00'],
    ['Yellow', '#ffd43b'],
    ['Green', '#2f9e44'],
    ['Blue', '#1971c2'],
    ['Violet', '#7048e8'],
    ['Pink', '#e64980'],
    ['Grey', '#868e96'],
  ] as [string, string][]
).map(([name, color]) => ({
  id: `swatch-${name.toLowerCase()}`,
  name,
  color,
  kind: 'process' as const,
  global: false,
}));
