import type { EtsFit } from './sheet-forecast';

/** Forecast `horizon` steps past the last observed point (horizon >= 1). */
export function forecastHorizon(fit: EtsFit, horizon: number): number {
  const index = fit.count - 1 + horizon;
  const s = fit.period ? (fit.seasonal[index % fit.period] as number) : 0;
  return fit.level + horizon * fit.trend + s;
}
