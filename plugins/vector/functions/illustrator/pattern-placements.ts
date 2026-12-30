import type { PatternPaint } from './model';
import { patternPitch } from './pattern-pitch';
import type { Bounds, PatternPlacement } from './patterns';

/** Tile placements covering bounds (capped), honouring tile type,
 * rotation is applied by the renderer around offset; placements are
 * in unrotated tile space. Overlap order: front = later placements
 * last (paint order), back = reversed. */
export function patternPlacements(
  paint: PatternPaint,
  bounds: Bounds,
  cap = 4096,
): PatternPlacement[] {
  const { pitchX, pitchY, altOffsetX, altOffsetY } = patternPitch(paint);
  const col0 = Math.floor((bounds.x - paint.offsetX) / pitchX) - 1;
  const col1 = Math.ceil((bounds.x + bounds.width - paint.offsetX) / pitchX) + 1;
  const row0 = Math.floor((bounds.y - paint.offsetY) / pitchY) - 1;
  const row1 = Math.ceil((bounds.y + bounds.height - paint.offsetY) / pitchY) + 1;
  const out: PatternPlacement[] = [];
  for (let row = row0; row <= row1 && out.length < cap; row++) {
    for (let col = col0; col <= col1 && out.length < cap; col++) {
      const altRow = Math.abs(row % 2) === 1;
      const altCol = Math.abs(col % 2) === 1;
      out.push({
        x: paint.offsetX + col * pitchX + (altRow ? altOffsetX : 0),
        y: paint.offsetY + row * pitchY + (altCol ? altOffsetY : 0),
        col,
        row,
      });
    }
  }
  return paint.overlapFront === false ? out.reverse() : out;
}
