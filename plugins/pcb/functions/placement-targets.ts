import type { Board } from './board';

export function targets(board: Board, uuids: string[]) {
  const wanted = new Set(uuids);
  const found = board.footprints.filter((fp) => wanted.has(fp.uuid));
  if (found.length === 0) throw new Error('no matching footprints');
  return {
    movable: found.filter((fp) => !fp.locked),
    skippedLocked: found.filter((fp) => fp.locked).map((fp) => fp.uuid),
  };
}
