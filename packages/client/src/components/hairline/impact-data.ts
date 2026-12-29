import { curveAt, tangents } from './chart-curve';

export type ImpactChange = {
  samples: number;
  before: number;
  after: number;
  percent: number | null;
};

export function impactData(before: readonly number[], after: readonly number[]) {
  const count = Math.min(before.length, after.length);
  const left = before.slice(-count).reverse(),
    right = after.slice(0, count);
  if (count < 2 || !left.every(Number.isFinite) || !right.every(Number.isFinite)) return null;

  const high = Math.max(...left, ...right),
    low = Math.min(...left, ...right);
  const rough = (high - low || Math.abs(high) || 1) / 3;
  const order = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((k) => k * order >= rough) ?? 10) * order;
  const bottom = Math.floor(low / step) * step - (high === low ? step : 0);
  const divisions = Math.max(2, Math.ceil((high - bottom) / step));
  const ticks = Array.from(
    { length: divisions + 1 },
    (_, i) => +(bottom + i * step).toPrecision(10),
  );
  const xs = left.map((_, i) => i + 1);
  function series(values: number[]) {
    let sum = 0;
    const means = values.map((v, i) => (sum += v) / (i + 1));
    const slopes = tangents(xs, values);
    return { values, means, at: (x: number) => curveAt(xs, values, slopes, x) };
  }
  const past = series(left),
    future = series(right);
  function summary(samples: number): ImpactChange {
    const a = past.means[samples - 1],
      b = future.means[samples - 1];
    return {
      samples,
      before: a,
      after: b,
      percent: a === 0 ? null : ((b - a) / Math.abs(a)) * 100,
    };
  }
  return { count, past, future, summary, ticks, bottom, span: step * divisions };
}

export type ImpactData = NonNullable<ReturnType<typeof impactData>>;
export const fit = (n: number, count: number) => Math.min(count, Math.max(2, Math.round(n) || 2));
export const distanceLabel = (n: number, interval: number, suffix: string) =>
  `${+(n * interval).toFixed(6)}${suffix}`;
