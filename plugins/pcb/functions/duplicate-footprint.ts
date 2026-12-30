import type { Board } from './board';
import { nextReference } from './next-reference';
import type { PlacementResult } from './placement';
import { applyPositions } from './placement-apply-positions';
import { cloneFootprint } from './placement-clone-footprint';
import { sourceFootprint } from './placement-source-footprint';

/** Duplicate one footprint with the next free reference (pads keep their nets). */
export function duplicateFootprint(
  board: Board,
  uuid: string,
  offsetX = 5,
  offsetY = 0,
): PlacementResult {
  const source = sourceFootprint(board, uuid);
  const copy = cloneFootprint(
    source,
    nextReference(board, source.reference),
    source.x + offsetX,
    source.y + offsetY,
    source.angle,
  );
  return applyPositions(board, new Map(), [], [copy]);
}
