import type { PatternPaint, PatternTileType } from './model';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PATTERN_TILE_TYPES: PatternTileType[] = [
  'grid',
  'brick-row',
  'brick-column',
  'hex-column',
  'hex-row',
];

export interface PatternPlacement {
  x: number;
  y: number;
  col: number;
  row: number;
}

export interface PatternLibrary {
  name: string;
  patterns: Array<{ name: string; paint: PatternPaint }>;
}
export { defaultPatternPaint } from './default-pattern-paint';
export { expandPattern } from './expand-pattern';
export { patternPlacements } from './pattern-placements';
