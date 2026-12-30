import type { Board, FootprintInstance } from './board';

export function sourceFootprint(board: Board, uuid: string): FootprintInstance {
  const source = board.footprints.find((fp) => fp.uuid === uuid);
  if (!source) throw new Error('footprint not found');
  return source;
}
