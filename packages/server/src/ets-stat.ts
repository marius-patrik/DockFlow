import type { EtsFit, PreparedSeries } from './sheet-forecast';

/** FORECAST.ETS.STAT statistic types 1..8. */
export function etsStat(fit: EtsFit, series: PreparedSeries, statType: number): number {
  const residuals = fit.residuals.slice(1);
  const mae = residuals.reduce((s, r) => s + Math.abs(r), 0) / Math.max(residuals.length, 1);
  switch (Math.trunc(statType)) {
    case 1:
      return fit.alpha;
    case 2:
      return fit.beta;
    case 3:
      return fit.gamma;
    case 4: {
      const m = fit.period || 1;
      const diffs = series.values
        .slice(m)
        .map((v, i) => Math.abs(v - (series.values[i] as number)));
      const scale = diffs.reduce((a, b) => a + b, 0) / Math.max(diffs.length, 1);
      return scale ? mae / scale : 0;
    }
    case 5: {
      const terms = series.values.slice(1).map((v, i) => {
        const f = fit.fitted[i + 1] as number;
        const denom = (Math.abs(v) + Math.abs(f)) / 2;
        return denom ? Math.abs(v - f) / denom : 0;
      });
      return terms.reduce((a, b) => a + b, 0) / Math.max(terms.length, 1);
    }
    case 6:
      return mae;
    case 7:
      return Math.sqrt(fit.sse / Math.max(fit.count - 1, 1));
    case 8:
      return fit.step;
    default:
      throw new Error(`Invalid FORECAST.ETS.STAT type: ${statType}`);
  }
}
