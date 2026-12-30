import type { Board } from './board';
import type { PlacementResult } from './placement';
import { targets } from './placement-targets';

/** Lock or unlock a set of footprints (tracks/graphics lock with their items). */
export function setFootprintsLocked(
  board: Board,
  uuids: string[],
  locked: boolean,
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  void movable;
  void skippedLocked;
  const wanted = new Set(uuids);
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) => (wanted.has(fp.uuid) ? { ...fp, locked } : fp)),
    },
    moved: uuids.filter((uuid) => board.footprints.some((fp) => fp.uuid === uuid)),
    skippedLocked: [],
    created: [],
  };
}
