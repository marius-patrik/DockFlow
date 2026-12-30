import type { Bounds } from './board-navigation';

export const centreOf = (b: Bounds): [number, number] => [
  (b.minX + b.maxX) / 2,
  (b.minY + b.maxY) / 2,
];
