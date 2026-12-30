import type { PatternPaint } from './model';
import { patternPitch } from './pattern-pitch';
import { patternTileSize } from './pattern-tile-size';

/** Tile-local coordinates of a document point (for sampling). */
export function patternLocalPoint(
  paint: PatternPaint,
  point: { x: number; y: number },
): { u: number; v: number } {
  const { width, height } = patternTileSize(paint);
  const { pitchX, pitchY, altOffsetX, altOffsetY } = patternPitch(paint);
  const rad = (-paint.rotation * Math.PI) / 180;
  const px = point.x - paint.offsetX;
  const py = point.y - paint.offsetY;
  const rx = px * Math.cos(rad) - py * Math.sin(rad);
  const ry = px * Math.sin(rad) + py * Math.cos(rad);
  const row = Math.floor(ry / pitchY);
  const col = Math.floor(rx / pitchX);
  const shiftX = Math.abs(row % 2) === 1 ? altOffsetX : 0;
  const shiftY = Math.abs(col % 2) === 1 ? altOffsetY : 0;
  const u = (((rx - shiftX) % width) + width) % width;
  const v = (((ry - shiftY) % height) + height) % height;
  return { u: u / width, v: v / height };
}
