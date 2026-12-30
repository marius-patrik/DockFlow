import type { Board } from './board';
import type { AlignMode, PlacementResult } from './placement';
import { applyPositions } from './placement-apply-positions';
import { footprintBounds } from './placement-footprint-bounds';
import { targets } from './placement-targets';

/** Align movable footprints to the extreme/centre courtyard edge of the group. */
export function alignFootprints(board: Board, uuids: string[], mode: AlignMode): PlacementResult {
  const { movable, skippedLocked } = targets(board, uuids);
  if (movable.length < 2) throw new Error('align needs at least two unlocked footprints');
  const bounds = movable.map((fp) => ({ fp, box: footprintBounds(fp) }));
  const positions = new Map<string, { x: number; y: number }>();
  for (const { fp, box } of bounds) {
    let { x, y } = fp;
    if (mode === 'left') x += Math.min(...bounds.map((b) => b.box.left)) - box.left;
    if (mode === 'right') x += Math.max(...bounds.map((b) => b.box.right)) - box.right;
    if (mode === 'center-x')
      x =
        (Math.min(...bounds.map((b) => b.box.left)) + Math.max(...bounds.map((b) => b.box.right))) /
        2;
    if (mode === 'top') y += Math.min(...bounds.map((b) => b.box.top)) - box.top;
    if (mode === 'bottom') y += Math.max(...bounds.map((b) => b.box.bottom)) - box.bottom;
    if (mode === 'center-y')
      y =
        (Math.min(...bounds.map((b) => b.box.top)) + Math.max(...bounds.map((b) => b.box.bottom))) /
        2;
    positions.set(fp.uuid, { x, y });
  }
  return applyPositions(board, positions, skippedLocked);
}
