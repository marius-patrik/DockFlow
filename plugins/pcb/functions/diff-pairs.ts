import type { Board } from './board';
import type { DiffPair } from './board-setup';
import { netTrackLengthMm } from './net-track-length-mm';

/** Pairs by `_P/_N`, `+/-`, `_DP/_DN` suffix conventions. */
export function diffPairs(board: Board): DiffPair[] {
  const byName = new Map(board.nets.map((net) => [net.name, net.id]));
  const pairs: DiffPair[] = [];
  const seen = new Set<string>();
  for (const net of board.nets) {
    const match = /^(.*?)(_P|\+|_DP)$/.exec(net.name);
    if (!match) continue;
    const base = match[1] as string;
    const negativeName =
      match[2] === '+' ? `${base}-` : match[2] === '_DP' ? `${base}_DN` : `${base}_N`;
    const negativeId = byName.get(negativeName);
    if (negativeId === undefined || seen.has(base)) continue;
    seen.add(base);
    const positiveLengthMm = netTrackLengthMm(board, net.id);
    const negativeLengthMm = netTrackLengthMm(board, negativeId);
    pairs.push({
      base,
      positive: net.name,
      negative: negativeName,
      positiveLengthMm,
      negativeLengthMm,
      skewMm: Math.abs(positiveLengthMm - negativeLengthMm),
    });
  }
  return pairs;
}
