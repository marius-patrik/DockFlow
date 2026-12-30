import type { Board, FootprintInstance } from './board';
import type { ArrangeGridOptions, PlacementResult } from './placement';
import { applyPositions } from './placement-apply-positions';
import { targets } from './placement-targets';

/** Arrange in a grid; default origin is the group's top-left footprint centre. */
export function arrangeGrid(
  board: Board,
  uuids: string[],
  options: ArrangeGridOptions,
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length === 0) throw new Error('arrange needs at least one unlocked footprint');
  if (!Number.isInteger(options.columns) || options.columns < 1 || options.columns > 1000)
    throw new Error('columns must be an integer between 1 and 1000');
  const ordered =
    options.order === 'reference'
      ? [...movable].sort((a, b) =>
          a.reference.localeCompare(b.reference, undefined, { numeric: true }),
        )
      : uuids
          .map((uuid) => movable.find((fp) => fp.uuid === uuid))
          .filter((fp): fp is FootprintInstance => Boolean(fp));
  const originX = options.originX ?? Math.min(...ordered.map((fp) => fp.x));
  const originY = options.originY ?? Math.min(...ordered.map((fp) => fp.y));
  const positions = new Map(
    ordered.map((fp, index) => [
      fp.uuid,
      {
        x: originX + (index % options.columns) * options.pitchX,
        y: originY + Math.floor(index / options.columns) * options.pitchY,
      },
    ]),
  );
  return applyPositions(board, positions, skippedLocked);
}
