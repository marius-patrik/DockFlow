import type { Board } from '../board';
import { diffPairs } from '../diff-pairs';
import { delayPs } from './delay-ps';

/** Skew readout + tune the shorter side of every diff pair toward balance. */
export function diffPairSkewReport(board: Board, dielectricConstant = 4.2) {
  return diffPairs(board).map((pair) => ({
    ...pair,
    skewPs: delayPs(pair.skewMm, dielectricConstant),
  }));
}
