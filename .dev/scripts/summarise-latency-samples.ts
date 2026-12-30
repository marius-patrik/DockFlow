import { latencyMedian } from '../../packages/client/src/lib/perf/latency-median';

export interface LatencySampleSummary {
  /** True only when every planned sample was actually observed. */
  ok: boolean;
  /** Median of the observed samples; NaN when none were observed. */
  medianMs: number;
  observed: number;
  total: number;
}

/**
 * Verdict for one latency measurement (input latency first, no budget):
 * the median is reported for whatever was observed, but the measurement
 * only passes when every planned sample landed as a finite,
 * non-negative duration. A missing target, an unrendered panel or a
 * keystroke that never applied records NaN at the call site, and one
 * such sample fails the measurement instead of being silently dropped
 * from the median — unobserved never reads as fast.
 */
export function summariseLatencySamples(samples: readonly number[]): LatencySampleSummary {
  const observed = samples.filter((sample) => Number.isFinite(sample) && sample >= 0);
  return {
    ok: samples.length > 0 && observed.length === samples.length,
    medianMs: latencyMedian(observed),
    observed: observed.length,
    total: samples.length,
  };
}
