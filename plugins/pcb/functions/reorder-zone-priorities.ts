import type { Board } from './board';

/** Assign descending priorities from a manager order (first = highest). */
export function reorderZonePriorities(board: Board, orderedUuids: string[]): Board {
  const rank = new Map(orderedUuids.map((uuid, i) => [uuid, orderedUuids.length - i]));
  return {
    ...board,
    zones: board.zones.map((zone) =>
      rank.has(zone.uuid) ? { ...zone, priority: rank.get(zone.uuid) as number } : zone,
    ),
  };
}
