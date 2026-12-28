import { latencyMedian } from './latency-median';

/**
 * Latency verdict against the perf budget. No samples is a failure —
 * a measurement whose target was never found proves nothing and must
 * never read as a fast paint. Dev/CI noise inflates timings, so the
 * regression gate is 4x budget; over budget inside the gate warns.
 */
export type LatencyVerdict = 'pass' | 'warn' | 'fail';

export function latencyVerdict(samples: readonly number[], budgetMs: number): LatencyVerdict {
  const median = latencyMedian(samples);
  if (!Number.isFinite(median)) return 'fail';
  if (median > budgetMs * 4) return 'fail';
  if (median > budgetMs) return 'warn';
  return 'pass';
}
