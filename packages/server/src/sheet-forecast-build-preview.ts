import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { confidenceHalfWidth } from './confidence-half-width';
import { etsStat } from './ets-stat';
import { forecastHorizon } from './forecast-horizon';
import { resolveFit } from './resolve-fit';
import { type ForecastPreview, type ForecastSheetInput, type RangeRef } from './sheet-forecast';
import { parseRange } from './sheet-forecast-parse-range';
import { readRange } from './sheet-forecast-read-range';

export function buildPreview(
  workbook: SheetWorkbook,
  input: ForecastSheetInput,
): { preview: ForecastPreview; timelineRange: RangeRef; valuesRange: RangeRef } {
  const timelineRange = parseRange(workbook, input.timelineRange);
  const valuesRange = parseRange(workbook, input.valuesRange);
  const timeline = readRange(workbook, timelineRange).map((v) => v ?? Number.NaN);
  const values = readRange(workbook, valuesRange);
  const { series, fit } = resolveFit(timeline, values, input);
  const horizon = Math.max(
    1,
    Math.trunc(input.horizon ?? Math.max(1, Math.round(series.values.length / 4))),
  );
  const startIndex =
    input.forecastStart !== undefined
      ? Math.max(
          0,
          Math.min(
            series.timeline.length,
            Math.round((input.forecastStart - (series.timeline[0] as number)) / series.step),
          ),
        )
      : series.timeline.length;
  const total = series.timeline.length + horizon;
  const preview: ForecastPreview = {
    timeline: Array.from(
      { length: total },
      (_, i) => (series.timeline[0] as number) + i * series.step,
    ),
    actual: Array.from({ length: total }, (_, i) =>
      i < startIndex ? (series.values[i] as number) : null,
    ),
    forecast: [],
    lower: [],
    upper: [],
    seasonality: fit.period,
    alpha: fit.alpha,
    beta: fit.beta,
    gamma: fit.gamma,
    mae: etsStat(fit, series, 6),
    rmse: etsStat(fit, series, 7),
    step: series.step,
  };
  for (let i = 0; i < total; i++) {
    const h = i - (series.timeline.length - 1);
    const point = h >= 1 ? forecastHorizon(fit, h) : (fit.fitted[i] as number);
    const half = confidenceHalfWidth(fit, Math.max(h, 1), input.confidenceLevel ?? 0.95);
    preview.forecast.push(point);
    preview.lower.push(point - half);
    preview.upper.push(point + half);
  }
  return { preview, timelineRange, valuesRange };
}
