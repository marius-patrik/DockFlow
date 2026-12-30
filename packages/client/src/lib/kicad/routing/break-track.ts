import type { Board } from '../board';
import { newUuid } from '../schematic';
import type { Point } from './routing-types';

/** Break a track at the nearest point on it into two segments. */
export function breakTrack(board: Board, uuid: string, at: Point): Board {
  const track = board.tracks.find((entry) => entry.uuid === uuid);
  if (!track) return board;
  const dx = track.end[0] - track.start[0];
  const dy = track.end[1] - track.start[1];
  const lengthSq = dx * dx + dy * dy || 1;
  const t = Math.min(
    0.99,
    Math.max(0.01, ((at[0] - track.start[0]) * dx + (at[1] - track.start[1]) * dy) / lengthSq),
  );
  const mid: Point = [track.start[0] + dx * t, track.start[1] + dy * t];
  return {
    ...board,
    tracks: [
      ...board.tracks.filter((entry) => entry.uuid !== uuid),
      { ...track, uuid: newUuid(), end: mid },
      { ...track, uuid: newUuid(), start: mid },
    ],
  };
}
