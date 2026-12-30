/** Fold a BPM ratio into [sqrt(1/2), sqrt(2)) so half/double-time match. */
export function foldedBpmDeltaPct(fromBpm: number, toBpm: number): number {
  let ratio = toBpm / fromBpm;
  while (ratio >= Math.SQRT2) ratio /= 2;
  while (ratio < Math.SQRT1_2) ratio *= 2;
  return Math.round((ratio - 1) * 1000) / 10;
}
