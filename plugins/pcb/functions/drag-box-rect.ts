import type { Bounds } from './board-navigation';

export function dragBoxRect(startBoard: [number, number], endBoard: [number, number]): Bounds {
  return {
    minX: Math.min(startBoard[0], endBoard[0]),
    minY: Math.min(startBoard[1], endBoard[1]),
    maxX: Math.max(startBoard[0], endBoard[0]),
    maxY: Math.max(startBoard[1], endBoard[1]),
  };
}
