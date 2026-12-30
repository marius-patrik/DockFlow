import type { BranchForecast, ForecastRisk } from './merge-forecast';

export function summariseForecasts(forecasts: BranchForecast[]): Record<ForecastRisk, number> {
  const counts: Record<ForecastRisk, number> = { clean: 0, low: 0, medium: 0, high: 0 };
  for (const f of forecasts) counts[f.risk]++;
  return counts;
}
