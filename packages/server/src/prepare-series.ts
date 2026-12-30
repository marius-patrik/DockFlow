import type { ForecastOptions, PreparedSeries } from './sheet-forecast';

const aggregate = (xs: number[], code: number): number => {
  switch (code) {
    case 2:
    case 3:
      return xs.length;
    case 4:
      return Math.max(...xs);
    case 5: {
      const s = [...xs].sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
    }
    case 6:
      return Math.min(...xs);
    case 7:
      return xs.reduce((a, b) => a + b, 0);
    default:
      return xs.reduce((a, b) => a + b, 0) / xs.length;
  }
};

/** Sort, aggregate duplicates, regularise to the smallest step, fill gaps. */
export function prepareSeries(
  timeline: number[],
  values: (number | null)[],
  options: ForecastOptions = {},
): PreparedSeries {
  const pairs = timeline
    .map((t, i) => ({ t, v: values[i] ?? null }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);
  if (pairs.length < 3) throw new Error('Forecast needs at least 3 timeline points');
  const byTime = new Map<number, number[]>();
  for (const p of pairs) {
    if (p.v === null || !Number.isFinite(p.v)) continue;
    byTime.set(p.t, [...(byTime.get(p.t) ?? []), p.v]);
  }
  const times = [...new Set(pairs.map((p) => p.t))].sort((a, b) => a - b);
  const diffs = times
    .slice(1)
    .map((t, i) => t - (times[i] as number))
    .filter((d) => d > 0);
  if (!diffs.length) throw new Error('Forecast timeline has no increasing steps');
  const step = Math.min(...diffs);
  const start = times[0] as number;
  const count = Math.round(((times[times.length - 1] as number) - start) / step) + 1;
  if (count > 100_000) throw new Error('Forecast timeline is too large');
  const raw: (number | null)[] = Array.from({ length: count }, (_, i) => {
    const xs = byTime.get(start + i * step);
    return xs?.length ? aggregate(xs, options.aggregation ?? 1) : null;
  });
  const known = raw.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  if (known.length < 3) throw new Error('Forecast needs at least 3 numeric values');
  const filled = raw.map((v, i) => {
    if (v !== null) return v;
    if ((options.dataCompletion ?? 1) === 0) return 0;
    const before = [...known].reverse().find((k) => k < i);
    const after = known.find((k) => k > i);
    if (before === undefined) return raw[after as number] as number;
    if (after === undefined) return raw[before] as number;
    const lo = raw[before] as number;
    const hi = raw[after] as number;
    return lo + ((hi - lo) * (i - before)) / (after - before);
  });
  return {
    timeline: Array.from({ length: count }, (_, i) => start + i * step),
    values: filled,
    step,
  };
}
