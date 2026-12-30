import { forecastHorizon } from './forecast-horizon';
import type { EtsFit, PreparedSeries } from './sheet-forecast';

/** Forecast at an arbitrary timeline target (fitted value inside history). */
export function forecastAt(fit: EtsFit, series: PreparedSeries, target: number): number {
  const horizon = Math.round((target - fit.lastTimeline) / fit.step);
  if (horizon >= 1) return forecastHorizon(fit, horizon);
  const index = Math.round((target - (series.timeline[0] as number)) / fit.step);
  if (index < 0 || index >= fit.count) {
    return forecastHorizon(fit, Math.max(horizon, 1));
  }
  return fit.fitted[index] as number;
}
