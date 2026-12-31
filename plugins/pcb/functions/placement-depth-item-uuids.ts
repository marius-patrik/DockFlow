import type { Board } from './board';

export function itemUuids(board: Board): Set<string> {
  return new Set(
    [...board.footprints, ...board.tracks, ...board.vias, ...board.graphics, ...board.zones].map(
      (item) => item.uuid,
    ),
  );
}
