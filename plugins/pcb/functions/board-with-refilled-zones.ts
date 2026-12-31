import type { Board, Zone } from './board';

/**
 * Merge a refill result into the current board: only `filledPolygons`
 * move, matched by zone uuid, so edits made while the refill ran (and
 * zones deleted meanwhile) survive instead of being overwritten.
 */
export function boardWithRefilledZones(board: Board, refilledZones: Zone[]): Board {
  const filledByUuid = new Map(refilledZones.map((zone) => [zone.uuid, zone.filledPolygons]));
  return {
    ...board,
    zones: board.zones.map((zone) =>
      filledByUuid.has(zone.uuid) ? { ...zone, filledPolygons: filledByUuid.get(zone.uuid) } : zone,
    ),
  };
}
