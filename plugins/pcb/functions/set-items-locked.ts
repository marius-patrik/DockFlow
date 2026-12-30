import type { Board } from './board';
import type { LockResult } from './placement-depth';

/** Lock/unlock any board items by uuid (footprints, tracks, vias, graphics). */
export function setItemsLocked(board: Board, uuids: string[], locked: boolean): LockResult {
  const wanted = new Set(uuids);
  const apply = <T extends { uuid: string; locked?: boolean | undefined }>(items: T[]) => {
    let count = 0;
    const next = items.map((item) => {
      if (!wanted.has(item.uuid)) return item;
      count += 1;
      return { ...item, locked: locked || undefined };
    });
    return { next, count };
  };
  const footprints = apply(board.footprints);
  const tracks = apply(board.tracks);
  const vias = apply(board.vias);
  const graphics = apply(board.graphics);
  const known = new Set(
    [...board.footprints, ...board.tracks, ...board.vias, ...board.graphics].map(
      (item) => item.uuid,
    ),
  );
  return {
    board: {
      ...board,
      footprints: footprints.next,
      tracks: tracks.next,
      vias: vias.next,
      graphics: graphics.next,
    },
    footprints: footprints.count,
    tracks: tracks.count,
    vias: vias.count,
    graphics: graphics.count,
    unknown: uuids.filter((uuid) => !known.has(uuid)),
  };
}
