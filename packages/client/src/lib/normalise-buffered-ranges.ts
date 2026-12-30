/** Merge/clamp buffered ranges into sorted, non-overlapping seconds. */
export function normaliseBufferedRanges(
  ranges: readonly (readonly [number, number])[],
  durationSec: number,
): Array<[number, number]> {
  const clean = ranges
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .map(([start, end]): [number, number] => [
      Math.max(0, start),
      durationSec > 0 ? Math.min(end, durationSec) : end,
    ])
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const range of clean) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  return merged;
}
