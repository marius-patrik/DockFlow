import type { SheetChart } from '../sheet-model';
import { fmt } from './fmt';
import { isNumber } from './is-number';
import { linearRegression } from './linear-regression';
import type { ChartSeriesData } from './part-01';

export function computeTrendline(
  chart: SheetChart,
  values: (number | null)[],
): ChartSeriesData['trendline'] {
  const spec = chart.trendline;
  if (spec.type === 'none') return undefined;
  const points = values
    .map((y, x) => (y === null ? null : { x, y }))
    .filter((p): p is { x: number; y: number } => p !== null);
  if (points.length < 2) return undefined;
  const from = -spec.forecastBackward;
  const to = values.length - 1 + spec.forecastForward;
  const sample = (fn: (x: number) => number) => {
    const out: { x: number; y: number }[] = [];
    const steps = Math.max(2, Math.ceil(to - from) + 1);
    for (let i = 0; i < steps; i++) {
      const x = from + ((to - from) * i) / (steps - 1);
      const y = fn(x);
      if (Number.isFinite(y)) out.push({ x, y });
    }
    return out;
  };
  if (spec.type === 'movingAverage') {
    const out: { x: number; y: number }[] = [];
    for (let i = spec.period - 1; i < values.length; i++) {
      const window = values.slice(i - spec.period + 1, i + 1).filter(isNumber);
      if (window.length) out.push({ x: i, y: window.reduce((a, b) => a + b, 0) / window.length });
    }
    return { points: out };
  }
  if (spec.type === 'polynomial') {
    // Least squares for degree 2 via normal equations (3x3 solve).
    const degree = Math.min(spec.order, 2);
    const size = degree + 1;
    const matrix = Array.from({ length: size }, () => Array(size + 1).fill(0) as number[]);
    for (const p of points)
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++)
          (matrix[i] as number[])[j] = ((matrix[i] as number[])[j] as number) + p.x ** (i + j);
        (matrix[i] as number[])[size] = ((matrix[i] as number[])[size] as number) + p.y * p.x ** i;
      }
    for (let i = 0; i < size; i++) {
      const pivot = matrix[i] as number[];
      const divisor = pivot[i] as number;
      if (divisor === 0) return undefined;
      for (let j = i; j <= size; j++) pivot[j] = (pivot[j] as number) / divisor;
      for (let k = 0; k < size; k++) {
        if (k === i) continue;
        const row = matrix[k] as number[];
        const factor = row[i] as number;
        for (let j = i; j <= size; j++) row[j] = (row[j] as number) - factor * (pivot[j] as number);
      }
    }
    const coef = matrix.map((row) => row[size] as number);
    const fn = (x: number) => coef.reduce((a, c, i) => a + c * x ** i, 0);
    const meanY = points.reduce((a, p) => a + p.y, 0) / points.length;
    const ssTot = points.reduce((a, p) => a + (p.y - meanY) ** 2, 0);
    const ssRes = points.reduce((a, p) => a + (p.y - fn(p.x)) ** 2, 0);
    return {
      points: sample(fn),
      equation: spec.displayEquation
        ? `y = ${coef
            .map((c, i) => `${fmt(c)}${i ? `x^${i}` : ''}`)
            .reverse()
            .join(' + ')}`
        : undefined,
      rSquared: spec.displayRSquared && ssTot ? 1 - ssRes / ssTot : undefined,
    };
  }
  const transform =
    spec.type === 'exponential'
      ? {
          x: (x: number) => x,
          y: (y: number) => Math.log(y),
          inv: (x: number, a: number, b: number) => Math.exp(b) * Math.exp(a * x),
          eq: (a: number, b: number) => `y = ${fmt(Math.exp(b))}e^(${fmt(a)}x)`,
        }
      : spec.type === 'logarithmic'
        ? {
            x: (x: number) => Math.log(x + 1),
            y: (y: number) => y,
            inv: (x: number, a: number, b: number) => a * Math.log(x + 1) + b,
            eq: (a: number, b: number) => `y = ${fmt(a)}ln(x) + ${fmt(b)}`,
          }
        : spec.type === 'power'
          ? {
              x: (x: number) => Math.log(x + 1),
              y: (y: number) => Math.log(y),
              inv: (x: number, a: number, b: number) => Math.exp(b) * (x + 1) ** a,
              eq: (a: number, b: number) => `y = ${fmt(Math.exp(b))}x^${fmt(a)}`,
            }
          : {
              x: (x: number) => x,
              y: (y: number) => y,
              inv: (x: number, a: number, b: number) => a * x + b,
              eq: (a: number, b: number) => `y = ${fmt(a)}x + ${fmt(b)}`,
            };
  const usable = points.filter(
    (p) =>
      Number.isFinite(transform.x(p.x)) &&
      Number.isFinite(transform.y(p.y)) &&
      (spec.type === 'linear' || spec.type === 'logarithmic' || p.y > 0),
  );
  if (usable.length < 2) return undefined;
  const { slope, intercept, rSquared } = linearRegression(
    usable.map((p) => ({ x: transform.x(p.x), y: transform.y(p.y) })),
  );
  return {
    points: sample((x) => transform.inv(x, slope, intercept)),
    equation: spec.displayEquation ? transform.eq(slope, intercept) : undefined,
    rSquared: spec.displayRSquared ? rSquared : undefined,
  };
}
