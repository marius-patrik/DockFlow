import type { PatternPaint } from './model';
import { patternTileSize } from './pattern-tile-size';

/** Row/column pitch + alternate offset for a tile type. */
export function patternPitch(paint: PatternPaint): {
  pitchX: number;
  pitchY: number;
  altOffsetX: number;
  altOffsetY: number;
} {
  const { width, height } = patternTileSize(paint);
  switch (paint.tileType ?? 'grid') {
    case 'brick-row':
      return { pitchX: width, pitchY: height, altOffsetX: width / 2, altOffsetY: 0 };
    case 'brick-column':
      return { pitchX: width, pitchY: height, altOffsetX: 0, altOffsetY: height / 2 };
    case 'hex-column':
      return { pitchX: width * 0.75, pitchY: height, altOffsetX: 0, altOffsetY: height / 2 };
    case 'hex-row':
      return { pitchX: width, pitchY: height * 0.75, altOffsetX: width / 2, altOffsetY: 0 };
    default:
      return { pitchX: width, pitchY: height, altOffsetX: 0, altOffsetY: 0 };
  }
}
