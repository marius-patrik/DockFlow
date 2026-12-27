import type { ProbeMeasurement, ProbeStatus } from './probe-types';

export interface ProbeSummary {
  counts: Record<ProbeStatus, number>;
  /** Warn + fail, worst first (fail before warn, then largest error). */
  problems: ProbeMeasurement[];
}

export function summariseMeasurements(measurements: ProbeMeasurement[]): ProbeSummary {
  const counts: Record<ProbeStatus, number> = { pass: 0, info: 0, warn: 0, fail: 0 };
  for (const measurement of measurements) counts[measurement.status]++;
  const problems = measurements
    .filter((m) => m.status === 'warn' || m.status === 'fail')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'fail' ? -1 : 1;
      return Math.abs(b.value - b.expected) - Math.abs(a.value - a.expected);
    });
  return { counts, problems };
}

/** `4px`, `4.5px`, `-2px` — one decimal at most, no trailing zero. */
export function formatProbeValue(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Object.is(rounded, -0) ? 0 : rounded}px`;
}
