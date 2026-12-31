import type { Board } from './board';
import { nextReference } from './next-reference';
import type { ArrayOptions, PlacementResult } from './placement';
import { applyPositions } from './placement-apply-positions';
import { cloneFootprint } from './placement-clone-footprint';
import { sourceFootprint } from './placement-source-footprint';

/**
 * Array copies of one footprint (the original is instance 1). References
 * number sequentially from the next free value; copies keep pad nets so a
 * repeated block stays connected exactly like KiCad's array tool.
 */
export function arrayFootprint(board: Board, uuid: string, options: ArrayOptions): PlacementResult {
  const source = sourceFootprint(board, uuid);
  const spots: Array<{ x: number; y: number; angle: number }> = [];
  if (options.kind === 'linear') {
    if (!Number.isInteger(options.count) || options.count < 2 || options.count > 1000)
      throw new Error('count must be an integer between 2 and 1000');
    for (let i = 1; i < options.count; i++)
      spots.push({
        x: source.x + options.pitchX * i,
        y: source.y + options.pitchY * i,
        angle: source.angle + (options.angleStep ?? 0) * i,
      });
  } else if (options.kind === 'grid') {
    const { rows, columns } = options;
    if (
      !Number.isInteger(rows) ||
      !Number.isInteger(columns) ||
      rows < 1 ||
      columns < 1 ||
      rows * columns < 2 ||
      rows * columns > 1000
    )
      throw new Error('grid must hold between 2 and 1000 instances');
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        if (row === 0 && col === 0) continue;
        spots.push({
          x: source.x + options.pitchX * col,
          y: source.y + options.pitchY * row,
          angle: source.angle,
        });
      }
  } else {
    if (!Number.isInteger(options.count) || options.count < 2 || options.count > 1000)
      throw new Error('count must be an integer between 2 and 1000');
    if (!(options.radius > 0)) throw new Error('radius must be positive');
    const start = options.startAngle ?? -90;
    const step = options.angleStep ?? 360 / options.count;
    for (let i = 1; i < options.count; i++) {
      const degrees = start + step * i;
      const radians = (degrees * Math.PI) / 180;
      spots.push({
        x: source.x + options.radius * Math.cos(radians),
        y: source.y + options.radius * Math.sin(radians),
        angle:
          options.orient === 'radial'
            ? degrees + 90
            : options.orient === 'tangent'
              ? degrees + 180
              : source.angle,
      });
    }
  }
  const taken = new Set<string>();
  const created = spots.map((spot) => {
    const reference = nextReference(board, source.reference, taken);
    taken.add(reference);
    return cloneFootprint(source, reference, spot.x, spot.y, spot.angle);
  });
  return applyPositions(board, new Map(), [], created);
}
