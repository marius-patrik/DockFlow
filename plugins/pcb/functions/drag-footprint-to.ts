import type { Board } from './board';
import { dragFootprintWithConnectedTracks } from './drag-footprint-with-connected-tracks';
import type { ConnectedDragResult } from './placement';
import { round6 } from './placement-round6';
import { sourceFootprint } from './placement-source-footprint';

/**
 * Canvas-drag step: move one footprint so its centre lands on the absolute
 * board point (x, y), connected track endpoints following. Pointer-move
 * handlers call this once per event with the cursor-derived target, so
 * successive steps compose — endpoints that followed stay coincident with
 * their pads and keep following, and a step onto the current position is
 * a no-op that reports no moved endpoints.
 */
export function dragFootprintTo(
  board: Board,
  uuid: string,
  x: number,
  y: number,
): ConnectedDragResult {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('drag target must be finite');
  const source = sourceFootprint(board, uuid);
  const dx = round6(x - source.x);
  const dy = round6(y - source.y);
  if (dx === 0 && dy === 0) {
    if (source.locked) throw new Error(`${source.reference} is locked`);
    return {
      board,
      moved: [uuid],
      skippedLocked: [],
      created: [],
      movedTrackEndpoints: [],
      skippedLockedTracks: [],
    };
  }
  return dragFootprintWithConnectedTracks(board, uuid, dx, dy);
}
