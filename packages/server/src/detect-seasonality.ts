import { fitEts } from './fit-ets';
import type { PreparedSeries } from './sheet-forecast';

/** Detect seasonality: best period whose fit clearly beats non-seasonal. */
export function detectSeasonality(series: PreparedSeries): number {
  const base = fitEts(series, 0);
  let bestPeriod = 0;
  let bestSse = base.sse;
  const maxPeriod = Math.min(24, Math.floor(series.values.length / 2));
  for (let period = 2; period <= maxPeriod; period++) {
    const fit = fitEts(series, period);
    if (fit.sse < bestSse * 0.9) {
      bestSse = fit.sse;
      bestPeriod = period;
    }
  }
  return bestPeriod;
}
