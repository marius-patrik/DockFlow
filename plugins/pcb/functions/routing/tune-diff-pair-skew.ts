import type { Board } from '../board';
import { diffPairs } from '../diff-pairs';
import type { TuningSettings } from './diff-pair-types';
import { dist } from './dist';
import { tuneNetLength } from './tune-net-length';

/**
 * Dedicated diff-pair skew tuning tool (slice 42): meanders the shorter
 * side's longest segment toward the longer side's length and reports
 * skew before/after. Refuses with a reason instead of faking a tune.
 */
export function tuneDiffPairSkew(
  board: Board,
  base: string,
  settings: Omit<TuningSettings, 'targetLengthMm'> = {
    amplitudeMm: 1,
    spacingMm: 0.5,
    style: 'serpentine',
  },
): {
  board: Board;
  ok: boolean;
  reason?: string;
  tunedNet?: string;
  skewBeforeMm: number;
  skewAfterMm: number;
  addedMm: number;
} {
  const pair = diffPairs(board).find((entry) => entry.base === base);
  if (!pair)
    return {
      board,
      ok: false,
      reason: `No diff pair ${base}`,
      skewBeforeMm: 0,
      skewAfterMm: 0,
      addedMm: 0,
    };
  if (pair.skewMm < 1e-9) return { board, ok: true, skewBeforeMm: 0, skewAfterMm: 0, addedMm: 0 };
  const shorterIsPositive = pair.positiveLengthMm < pair.negativeLengthMm;
  const shorterName = shorterIsPositive ? pair.positive : pair.negative;
  const target = Math.max(pair.positiveLengthMm, pair.negativeLengthMm);
  const shorterId = board.nets.find((net) => net.name === shorterName)?.id;
  const track = board.tracks
    .filter((entry) => entry.netId === shorterId)
    .sort((a, b) => dist(b.start, b.end) - dist(a.start, a.end))[0];
  if (!track)
    return {
      board,
      ok: false,
      reason: `${shorterName} has no routed segment to tune`,
      skewBeforeMm: pair.skewMm,
      skewAfterMm: pair.skewMm,
      addedMm: 0,
    };
  const tuned = tuneNetLength(board, track.uuid, { ...settings, targetLengthMm: target });
  const after = diffPairs(tuned.board).find((entry) => entry.base === base);
  return {
    board: tuned.board,
    ok: true,
    tunedNet: shorterName,
    skewBeforeMm: pair.skewMm,
    skewAfterMm: after?.skewMm ?? pair.skewMm,
    addedMm: tuned.addedMm,
  };
}
