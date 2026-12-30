import type { Board } from '../board';

/** Swap P/N nets on existing pair tracks (polarity swap at a breakout). */
export function swapDiffPairPolarity(
  board: Board,
  positiveNetId: number,
  negativeNetId: number,
): Board {
  return {
    ...board,
    tracks: board.tracks.map((track) =>
      track.netId === positiveNetId
        ? { ...track, netId: negativeNetId }
        : track.netId === negativeNetId
          ? { ...track, netId: positiveNetId }
          : track,
    ),
    vias: board.vias.map((via) =>
      via.netId === positiveNetId
        ? { ...via, netId: negativeNetId }
        : via.netId === negativeNetId
          ? { ...via, netId: positiveNetId }
          : via,
    ),
  };
}
