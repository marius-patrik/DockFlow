import type { Board, FootprintInstance } from './board';
import { normalizeAngle } from './normalize-angle';
import type { PlacementResult } from './placement';
import { round6 } from './placement-round6';

export function applyPositions(
  board: Board,
  positions: Map<string, { x: number; y: number; angle?: number }>,
  skippedLocked: string[],
  created: FootprintInstance[] = [],
): PlacementResult {
  return {
    board: {
      ...board,
      footprints: [
        ...board.footprints.map((fp) => {
          const at = positions.get(fp.uuid);
          return at
            ? {
                ...fp,
                x: round6(at.x),
                y: round6(at.y),
                ...(at.angle === undefined ? {} : { angle: normalizeAngle(at.angle) }),
              }
            : fp;
        }),
        ...created,
      ],
    },
    moved: [...positions.keys()],
    skippedLocked,
    created: created.map((fp) => fp.uuid),
  };
}
