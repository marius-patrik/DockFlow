import type { Board } from './board';

export function netTrackLengthMm(board: Board, netId: number): number {
  return board.tracks
    .filter((track) => track.netId === netId)
    .reduce(
      (sum, track) =>
        sum + Math.hypot(track.end[0] - track.start[0], track.end[1] - track.start[1]),
      0,
    );
}
