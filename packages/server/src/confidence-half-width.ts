import { normalQuantile } from './normal-quantile';
import type { EtsFit } from './sheet-forecast';

/** Confidence half-width at a horizon: z * residual RMSE * sqrt(horizon). */
export function confidenceHalfWidth(fit: EtsFit, horizon: number, confidenceLevel = 0.95): number {
  const level = Math.min(Math.max(confidenceLevel, 0.01), 0.999);
  const rmse = Math.sqrt(fit.sse / Math.max(fit.count - 1, 1));
  return normalQuantile(0.5 + level / 2) * rmse * Math.sqrt(Math.max(horizon, 1));
}
