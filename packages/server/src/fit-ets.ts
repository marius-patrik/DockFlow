import type { EtsFit, PreparedSeries } from './sheet-forecast';

function runHoltWinters(
  values: number[],
  period: number,
  alpha: number,
  beta: number,
  gamma: number,
): { fitted: number[]; level: number; trend: number; seasonal: number[]; sse: number } {
  const n = values.length;
  const m = period > 1 ? period : 0;
  let level: number;
  let trend: number;
  const seasonal: number[] = m ? Array.from({ length: m }, () => 0) : [];
  if (m && n >= 2 * m) {
    const first = values.slice(0, m).reduce((a, b) => a + b, 0) / m;
    const second = values.slice(m, 2 * m).reduce((a, b) => a + b, 0) / m;
    level = first;
    trend = (second - first) / m;
    for (let i = 0; i < m; i++) seasonal[i] = (values[i] as number) - first;
  } else {
    level = values[0] as number;
    trend = n > 1 ? ((values[n - 1] as number) - level) / (n - 1) : 0;
  }
  const fitted: number[] = [];
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const s = m ? (seasonal[i % m] as number) : 0;
    const prediction = level + trend + s;
    fitted.push(prediction);
    const error = (values[i] as number) - prediction;
    if (i > 0) sse += error * error;
    const nextLevel = alpha * ((values[i] as number) - s) + (1 - alpha) * (level + trend);
    const nextTrend = beta * (nextLevel - level) + (1 - beta) * trend;
    if (m) seasonal[i % m] = gamma * ((values[i] as number) - nextLevel) + (1 - gamma) * s;
    level = nextLevel;
    trend = nextTrend;
  }
  return { fitted, level, trend, seasonal, sse };
}

/** Fit ETS for one period by SSE grid search over smoothing parameters. */
export function fitEts(series: PreparedSeries, period: number): EtsFit {
  const values = series.values;
  const m = period > 1 && values.length >= 2 * period ? period : 0;
  let best: ReturnType<typeof runHoltWinters> | null = null;
  let bestParams = { alpha: 0.3, beta: 0.1, gamma: 0.1 };
  for (let a = 1; a <= 19; a++) {
    for (let b = 0; b <= 10; b++) {
      for (let g = 0; g <= (m ? 10 : 0); g++) {
        const alpha = a / 20;
        const beta = b / 20;
        const gamma = g / 20;
        const run = runHoltWinters(values, m, alpha, beta, gamma);
        if (!best || run.sse < best.sse) {
          best = run;
          bestParams = { alpha, beta, gamma };
        }
      }
    }
  }
  const fit = best as ReturnType<typeof runHoltWinters>;
  return {
    period: m,
    ...bestParams,
    level: fit.level,
    trend: fit.trend,
    seasonal: fit.seasonal,
    fitted: fit.fitted,
    residuals: values.map((v, i) => v - (fit.fitted[i] as number)),
    sse: fit.sse,
    step: series.step,
    lastTimeline: series.timeline[series.timeline.length - 1] as number,
    count: values.length,
  };
}
