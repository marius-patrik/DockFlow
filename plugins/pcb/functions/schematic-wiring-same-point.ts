import { EPS, type Point } from './schematic-wiring';

export const samePoint = (a: Point, b: Point) =>
  Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;
