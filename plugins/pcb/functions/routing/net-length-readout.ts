import { type Board, netName } from '../board';
import { netTrackLengthMm } from '../net-track-length-mm';
import { delayPs } from './delay-ps';
import type { NetLengthReadout } from './diff-pair-types';

export function netLengthReadout(
  board: Board,
  netId: number,
  dielectricConstant = 4.2,
): NetLengthReadout {
  const lengthMm = netTrackLengthMm(board, netId);
  return {
    netId,
    net: netName(board, netId),
    lengthMm,
    delayPs: delayPs(lengthMm, dielectricConstant),
    viaCount: board.vias.filter((via) => via.netId === netId).length,
  };
}
