import type { Board, FootprintInstance } from './board';
import type { ArrangeCircleOptions, PlacementResult } from './placement';
import { applyPositions } from './placement-apply-positions';
import { targets } from './placement-targets';

/** Arrange evenly on a circle; default centre is the group centroid. */
export function arrangeCircle(
  board: Board,
  uuids: string[],
  options: ArrangeCircleOptions,
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length === 0) throw new Error('arrange needs at least one unlocked footprint');
  if (!(options.radius > 0)) throw new Error('radius must be positive');
  const ordered = uuids
    .map((uuid) => movable.find((fp) => fp.uuid === uuid))
    .filter((fp): fp is FootprintInstance => Boolean(fp));
  const centerX = options.centerX ?? ordered.reduce((sum, fp) => sum + fp.x, 0) / ordered.length;
  const centerY = options.centerY ?? ordered.reduce((sum, fp) => sum + fp.y, 0) / ordered.length;
  const start = options.startAngle ?? -90;
  const positions = new Map(
    ordered.map((fp, index) => {
      const degrees = start + (360 / ordered.length) * index;
      const radians = (degrees * Math.PI) / 180;
      const angle =
        options.orient === 'radial'
          ? degrees + 90
          : options.orient === 'tangent'
            ? degrees + 180
            : undefined;
      return [
        fp.uuid,
        {
          x: centerX + options.radius * Math.cos(radians),
          y: centerY + options.radius * Math.sin(radians),
          ...(angle === undefined ? {} : { angle }),
        },
      ];
    }),
  );
  return applyPositions(board, positions, skippedLocked);
}
