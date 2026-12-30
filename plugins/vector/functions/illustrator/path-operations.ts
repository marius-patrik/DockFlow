export { sanitizeRings } from './sanitize-rings';

export interface PathfinderOptions {
  /** Decimal places coordinates snap to (Illustrator precision). */
  precision: number;
  removeRedundantPoints: boolean;
  divideRemoveUnpainted: boolean;
  outlineRemoveUnpainted: boolean;
}

export interface SimplifyOptions {
  curvePrecision: number; // 0..100
  angleThreshold: number; // degrees; sharper corners survive
  straightLines: boolean;
  auto: boolean;
}

export type PathDirection = 'clockwise' | 'counter-clockwise' | 'open' | 'mixed';

export interface SplitGridOptions {
  rows: number;
  columns: number;
  rowGutter: number;
  columnGutter: number;
  totalWidth?: number | undefined;
  totalHeight?: number | undefined;
  addGuides: boolean;
}

export interface TrimMarkOptions {
  offset: number;
  length: number;
}
