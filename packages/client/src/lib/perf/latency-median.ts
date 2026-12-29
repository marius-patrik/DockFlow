/** Median of the finite latency samples; NaN when there are none. */
export function latencyMedian(samples: readonly number[]): number {
  const sorted = [...samples].filter(Number.isFinite).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
}
