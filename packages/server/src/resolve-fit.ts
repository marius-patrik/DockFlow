import { detectSeasonality } from './detect-seasonality';
import { fitEts } from './fit-ets';
import { prepareSeries } from './prepare-series';
import { type EtsFit, type ForecastOptions, fitCache, type PreparedSeries } from './sheet-forecast';

export function resolveFit(
  timeline: number[],
  values: (number | null)[],
  options: ForecastOptions = {},
): { series: PreparedSeries; fit: EtsFit } {
  const key = JSON.stringify([
    timeline,
    values,
    options.seasonality ?? 1,
    options.dataCompletion ?? 1,
    options.aggregation ?? 1,
  ]);
  const cached = fitCache.get(key);
  if (cached) return cached;
  const series = prepareSeries(timeline, values, options);
  const requested = Math.trunc(options.seasonality ?? 1);
  const period = requested === 1 ? detectSeasonality(series) : Math.max(requested, 0);
  const resolved = { series, fit: fitEts(series, period) };
  if (fitCache.size >= 64) fitCache.clear();
  fitCache.set(key, resolved);
  return resolved;
}
