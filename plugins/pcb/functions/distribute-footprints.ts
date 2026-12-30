import type { Board, FootprintInstance } from './board';
import type { PlacementResult } from './placement';
import { applyPositions } from './placement-apply-positions';
import { targets } from './placement-targets';

/** Equal centre spacing along an axis; the two extreme footprints stay put. */
export function distributeFootprints(
  board: Board,
  uuids: string[],
  axis: 'horizontal' | 'vertical',
): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length < 3) throw new Error('distribute needs at least three unlocked footprints');
  const sorted = [...movable].sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  const first = sorted[0] as FootprintInstance;
  const last = sorted[sorted.length - 1] as FootprintInstance;
  const start = axis === 'horizontal' ? first.x : first.y;
  const step = ((axis === 'horizontal' ? last.x : last.y) - start) / (sorted.length - 1);
  const positions = new Map(
    sorted.map((fp, index) => [
      fp.uuid,
      axis === 'horizontal'
        ? { x: start + step * index, y: fp.y }
        : { x: fp.x, y: start + step * index },
    ]),
  );
  return applyPositions(board, positions, skippedLocked);
}
