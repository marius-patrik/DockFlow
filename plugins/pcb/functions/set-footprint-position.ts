import type { Board } from './board';
import { normalizeAngle } from './normalize-angle';
import type { FootprintPosition, PlacementResult } from './placement';
import { round6 } from './placement-round6';
import { sourceFootprint } from './placement-source-footprint';

/** Exact position edit (the Position dialog) — arbitrary angle, side, lock flag. */
export function setFootprintPosition(
  board: Board,
  uuid: string,
  position: FootprintPosition,
): PlacementResult {
  const source = sourceFootprint(board, uuid);
  if (
    source.locked &&
    position.locked !== false &&
    (position.x !== undefined ||
      position.y !== undefined ||
      position.angle !== undefined ||
      position.layer !== undefined)
  )
    throw new Error(`${source.reference} is locked`);
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) =>
        fp.uuid === uuid
          ? {
              ...fp,
              ...(position.x === undefined ? {} : { x: round6(position.x) }),
              ...(position.y === undefined ? {} : { y: round6(position.y) }),
              ...(position.angle === undefined ? {} : { angle: normalizeAngle(position.angle) }),
              ...(position.layer === undefined ? {} : { layer: position.layer }),
              ...(position.locked === undefined ? {} : { locked: position.locked }),
            }
          : fp,
      ),
    },
    moved: [uuid],
    skippedLocked: [],
    created: [],
  };
}
