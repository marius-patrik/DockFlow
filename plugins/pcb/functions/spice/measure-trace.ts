import type { TraceMeasurements } from './simulation-types';

export function measureTrace(values: number[]): TraceMeasurements {
  if (values.length === 0) return { min: 0, max: 0, peakToPeak: 0, average: 0, rms: 0, final: 0 };
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  let squares = 0;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
    squares += value * value;
  }
  return {
    min,
    max,
    peakToPeak: max - min,
    average: sum / values.length,
    rms: Math.sqrt(squares / values.length),
    final: values[values.length - 1] as number,
  };
}
