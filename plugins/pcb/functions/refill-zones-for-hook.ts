import type { Board, Zone } from './board';
import { boardWithRefilledZones } from './board-with-refilled-zones';
import { shouldRefillZones, type ZoneRefillTrigger } from './should-refill-zones';
import type { ZoneRefillPolicy } from './zones';

/**
 * Save/export hook: when the policy asks for it, refill every zone
 * through `refill` (the server fill engine) and return the board the
 * caller must save/export, with the fresh fill merged in. Otherwise
 * the board passes through untouched and `refill` is never called.
 * A refill failure propagates so the caller aborts rather than
 * writing stale copper.
 */
export async function refillZonesForHook(
  board: Board,
  trigger: ZoneRefillTrigger,
  policy: ZoneRefillPolicy,
  refill: (board: Board) => Promise<{ board: { zones: Zone[] }; reports: unknown[] }>,
): Promise<{ board: Board; refilled: boolean; reports: unknown[] }> {
  if (!shouldRefillZones(policy, trigger, board.zones.length)) {
    return { board, refilled: false, reports: [] };
  }
  const result = await refill(board);
  return {
    board: boardWithRefilledZones(board, result.board.zones),
    refilled: true,
    reports: result.reports,
  };
}
