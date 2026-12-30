import type { Bounds } from './schematic-editor-types';

export const boundsOf = (points: Array<[number, number]>, pad = 0): Bounds => ({
  minX: Math.min(...points.map(([x]) => x)) - pad,
  minY: Math.min(...points.map(([, y]) => y)) - pad,
  maxX: Math.max(...points.map(([x]) => x)) + pad,
  maxY: Math.max(...points.map(([, y]) => y)) + pad,
});
