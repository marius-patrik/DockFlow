import type { PatternPaint } from './model';

export function patternTileSize(paint: PatternPaint): { width: number; height: number } {
  const sx = paint.scaleX ?? 1;
  const sy = paint.scaleY ?? 1;
  return {
    width: Math.max(2, (paint.tileWidth ?? paint.scale) * sx),
    height: Math.max(2, (paint.tileHeight ?? paint.scale) * sy),
  };
}
