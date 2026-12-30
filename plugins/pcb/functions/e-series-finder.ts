import { positive } from './calculators-positive';
import { eSeriesValues } from './e-series-values';

/** Nearest single / series-pair / parallel-pair E-series combination. */
export function eSeriesFinder(input: { targetOhm: number; series?: string | undefined }) {
  const target = positive('targetOhm', input.targetOhm);
  const values = eSeriesValues(input.series ?? 'E24');
  const near = values.filter((value) => value >= target / 20 && value <= target * 20);
  let best: {
    kind: string;
    resistorsOhm: number[];
    totalOhm: number;
    errorPercent: number;
  } | null = null;
  const consider = (kind: string, resistors: number[], total: number) => {
    const errorPercent = ((total - target) / target) * 100;
    if (!best || Math.abs(errorPercent) < Math.abs(best.errorPercent)) {
      best = { kind, resistorsOhm: resistors, totalOhm: total, errorPercent };
    }
  };
  for (const a of near) {
    consider('single', [a], a);
    for (const b of near) {
      if (b < a) continue;
      consider('series', [a, b], a + b);
      consider('parallel', [a, b], (a * b) / (a + b));
    }
  }
  const found = best as {
    kind: string;
    resistorsOhm: number[];
    totalOhm: number;
    errorPercent: number;
  } | null;
  if (!found) throw new RangeError('no combination found');
  return found;
}
