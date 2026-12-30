import type { Board } from '../board';
import type { Point } from './routing-types';
import { samePoint } from './same-point';

/**
 * Drag a segment sideways: both endpoints move by `delta`, and connected
 * neighbours keep their far ends (their shared ends follow), preserving
 * connectivity. Dragging a corner moves every segment end at that point.
 */
export function dragTrackSegment(board: Board, uuid: string, delta: Point): Board {
  const track = board.tracks.find((entry) => entry.uuid === uuid);
  if (!track) return board;
  const movedEnds = [track.start, track.end];
  return {
    ...board,
    tracks: board.tracks.map((entry) => {
      if (entry.uuid === uuid)
        return {
          ...entry,
          start: [entry.start[0] + delta[0], entry.start[1] + delta[1]] as Point,
          end: [entry.end[0] + delta[0], entry.end[1] + delta[1]] as Point,
        };
      const shift = (point: Point): Point =>
        movedEnds.some((end) => samePoint(end, point))
          ? [point[0] + delta[0], point[1] + delta[1]]
          : point;
      return { ...entry, start: shift(entry.start), end: shift(entry.end) };
    }),
  };
}
