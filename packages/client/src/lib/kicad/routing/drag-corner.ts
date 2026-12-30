import type { Board } from '../board';
import type { Point } from './routing-types';
import { samePoint } from './same-point';

export function dragCorner(board: Board, at: Point, delta: Point): Board {
  const target: Point = [at[0] + delta[0], at[1] + delta[1]];
  return {
    ...board,
    tracks: board.tracks.map((track) => ({
      ...track,
      start: samePoint(track.start, at) ? target : track.start,
      end: samePoint(track.end, at) ? target : track.end,
    })),
    vias: board.vias.map((via) =>
      samePoint([via.x, via.y], at) ? { ...via, x: target[0], y: target[1] } : via,
    ),
  };
}
