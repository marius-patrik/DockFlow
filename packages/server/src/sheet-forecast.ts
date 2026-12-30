import {
  blankOutline,
  blankPageSetup,
  columnLetters,
  type SheetWorkbook,
  sheetChartSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { type CellValue, SheetCalculator, withComputedValues } from './sheet-calc';
import { parseSheetRef } from './sheet-what-if';

/**
 * Data > Forecast (slice 21, .agents/notes/requirements/sheet-forecast.md): additive
 * Holt-Winters ETS with SSE-fitted smoothing parameters, seasonality
 * detection, missing-point completion and duplicate aggregation —
 * Excel FORECAST.ETS semantics. All processing server-side.
 */

export interface ForecastOptions {
  /** 0 = no seasonality, 1 = detect, >1 = manual period. */
  seasonality?: number | undefined;
  /** 0 = fill missing with zeros, 1 = linear interpolation. */
  dataCompletion?: number | undefined;
  /** Excel aggregation codes 1..7 (average..sum) for duplicate points. */
  aggregation?: number | undefined;
  /** 0..1, default 0.95. */
  confidenceLevel?: number | undefined;
}

export interface PreparedSeries {
  timeline: number[];
  values: number[];
  step: number;
}

export interface EtsFit {
  period: number;
  alpha: number;
  beta: number;
  gamma: number;
  level: number;
  trend: number;
  seasonal: number[];
  fitted: number[];
  residuals: number[];
  sse: number;
  step: number;
  lastTimeline: number;
  count: number;
}

const aggregate = (xs: number[], code: number): number => {
  switch (code) {
    case 2:
    case 3:
      return xs.length;
    case 4:
      return Math.max(...xs);
    case 5: {
      const s = [...xs].sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
    }
    case 6:
      return Math.min(...xs);
    case 7:
      return xs.reduce((a, b) => a + b, 0);
    default:
      return xs.reduce((a, b) => a + b, 0) / xs.length;
  }
};

/** Sort, aggregate duplicates, regularise to the smallest step, fill gaps. */
export function prepareSeries(
  timeline: number[],
  values: (number | null)[],
  options: ForecastOptions = {},
): PreparedSeries {
  const pairs = timeline
    .map((t, i) => ({ t, v: values[i] ?? null }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);
  if (pairs.length < 3) throw new Error('Forecast needs at least 3 timeline points');
  const byTime = new Map<number, number[]>();
  for (const p of pairs) {
    if (p.v === null || !Number.isFinite(p.v)) continue;
    byTime.set(p.t, [...(byTime.get(p.t) ?? []), p.v]);
  }
  const times = [...new Set(pairs.map((p) => p.t))].sort((a, b) => a - b);
  const diffs = times
    .slice(1)
    .map((t, i) => t - (times[i] as number))
    .filter((d) => d > 0);
  if (!diffs.length) throw new Error('Forecast timeline has no increasing steps');
  const step = Math.min(...diffs);
  const start = times[0] as number;
  const count = Math.round(((times[times.length - 1] as number) - start) / step) + 1;
  if (count > 100_000) throw new Error('Forecast timeline is too large');
  const raw: (number | null)[] = Array.from({ length: count }, (_, i) => {
    const xs = byTime.get(start + i * step);
    return xs?.length ? aggregate(xs, options.aggregation ?? 1) : null;
  });
  const known = raw.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  if (known.length < 3) throw new Error('Forecast needs at least 3 numeric values');
  const filled = raw.map((v, i) => {
    if (v !== null) return v;
    if ((options.dataCompletion ?? 1) === 0) return 0;
    const before = [...known].reverse().find((k) => k < i);
    const after = known.find((k) => k > i);
    if (before === undefined) return raw[after as number] as number;
    if (after === undefined) return raw[before] as number;
    const lo = raw[before] as number;
    const hi = raw[after] as number;
    return lo + ((hi - lo) * (i - before)) / (after - before);
  });
  return {
    timeline: Array.from({ length: count }, (_, i) => start + i * step),
    values: filled,
    step,
  };
}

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

/**
 * Fit cache: a forecast sheet holds one FORECAST.ETS formula per row
 * over identical ranges, so identical inputs must not refit (or rescan
 * seasonality) per cell. Bounded; keyed by exact series + options.
 */
const fitCache = new Map<string, { series: PreparedSeries; fit: EtsFit }>();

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

/** Forecast `horizon` steps past the last observed point (horizon >= 1). */
export function forecastHorizon(fit: EtsFit, horizon: number): number {
  const index = fit.count - 1 + horizon;
  const s = fit.period ? (fit.seasonal[index % fit.period] as number) : 0;
  return fit.level + horizon * fit.trend + s;
}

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

/** Inverse standard-normal CDF (Acklam approximation). */
export function normalQuantile(p: number): number {
  const poly = (coeffs: number[], x: number) => coeffs.reduce((acc, coeff) => acc * x + coeff, 0);
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
    2.506628277459239,
  ];
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
    -13.28068155288572, 1,
  ];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416, 1];
  const pLow = 0.02425;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return poly(c, q) / poly(d, q);
  }
  if (p > 1 - pLow) return -normalQuantile(1 - p);
  const q = p - 0.5;
  return (poly(a, q * q) * q) / poly(b, q * q);
}

/** Confidence half-width at a horizon: z * residual RMSE * sqrt(horizon). */
export function confidenceHalfWidth(fit: EtsFit, horizon: number, confidenceLevel = 0.95): number {
  const level = Math.min(Math.max(confidenceLevel, 0.01), 0.999);
  const rmse = Math.sqrt(fit.sse / Math.max(fit.count - 1, 1));
  return normalQuantile(0.5 + level / 2) * rmse * Math.sqrt(Math.max(horizon, 1));
}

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

export interface ForecastSheetInput extends ForecastOptions {
  timelineRange: string;
  valuesRange: string;
  /** Steps to forecast past the end of history (default: 25% of history). */
  horizon?: number | undefined;
  /** First timeline point to show as forecast instead of actual. */
  forecastStart?: number | undefined;
  chartType?: 'line' | 'column' | undefined;
}

interface RangeRef {
  sheetId: string;
  sheetName: string;
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
  a1: string;
}

function parseRange(workbook: SheetWorkbook, input: string): RangeRef {
  const [first, second] = input.split(':');
  const start = parseSheetRef(workbook, (first as string).trim());
  const end = second ? parseSheetRef(workbook, `${start.sheetName}!${second.trim()}`) : start;
  const startRow = Math.min(start.row, end.row);
  const endRow = Math.max(start.row, end.row);
  const startCol = Math.min(start.col, end.col);
  const endCol = Math.max(start.col, end.col);
  const sheetPrefix = `'${start.sheetName.replace(/'/g, "''")}'!`;
  return {
    sheetId: start.sheetId,
    sheetName: start.sheetName,
    startRow,
    startCol,
    endRow,
    endCol,
    a1: `${sheetPrefix}$${columnLetters(startCol)}$${startRow + 1}:$${columnLetters(endCol)}$${endRow + 1}`,
  };
}

function readRange(workbook: SheetWorkbook, range: RangeRef): (number | null)[] {
  const calculator = new SheetCalculator(workbook);
  const out: (number | null)[] = [];
  for (let row = range.startRow; row <= range.endRow; row++) {
    for (let col = range.startCol; col <= range.endCol; col++) {
      const value = calculator.cellValue(range.sheetId, row, col);
      out.push(typeof value === 'number' && Number.isFinite(value) ? value : null);
    }
  }
  return out;
}

export interface ForecastPreview {
  timeline: number[];
  actual: (number | null)[];
  forecast: number[];
  lower: number[];
  upper: number[];
  seasonality: number;
  alpha: number;
  beta: number;
  gamma: number;
  mae: number;
  rmse: number;
  step: number;
}

function buildPreview(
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

export function forecastPreview(
  workbook: SheetWorkbook,
  input: ForecastSheetInput,
): ForecastPreview {
  return buildPreview(workbook, input).preview;
}

/** Create the Forecast sheet: live-formula table plus chart object. */
export function createForecastSheet(
  workbook: SheetWorkbook,
  input: ForecastSheetInput,
): { workbook: SheetWorkbook; sheetName: string; preview: ForecastPreview } {
  const { preview, timelineRange, valuesRange } = buildPreview(workbook, input);
  const copy = structuredClone(workbook);
  const sheetId = `sheet-${Date.now().toString(36)}`;
  let sheetName = 'Forecast';
  let suffix = 2;
  while (copy.sheetOrder.some((id) => copy.sheets[id]?.name === sheetName)) {
    sheetName = `Forecast ${suffix}`;
    suffix += 1;
  }
  const seasonality = Math.trunc(input.seasonality ?? 1);
  const completion = Math.trunc(input.dataCompletion ?? 1);
  const aggregation = Math.trunc(input.aggregation ?? 1);
  const confidence = input.confidenceLevel ?? 0.95;
  const cellData: Record<string, Record<string, { v?: CellValue; f?: string }>> = {};
  const put = (row: number, col: number, cell: { v?: CellValue; f?: string }) => {
    cellData[String(row)] ??= {};
    (cellData[String(row)] as Record<string, { v?: CellValue; f?: string }>)[String(col)] = cell;
  };
  ['Timeline', 'Actual', 'Forecast', 'Lower Confidence Bound', 'Upper Confidence Bound'].forEach(
    (header, col) => {
      put(0, col, { v: header });
    },
  );
  preview.timeline.forEach((t, i) => {
    const row = i + 1;
    put(row, 0, { v: t });
    const actual = preview.actual[i];
    if (actual !== null && actual !== undefined) put(row, 1, { v: actual });
    put(row, 2, {
      f: `FORECAST.ETS($A${row + 1},${valuesRange.a1},${timelineRange.a1},${seasonality},${completion},${aggregation})`,
      v: preview.forecast[i] ?? null,
    });
    put(row, 3, {
      f: `$C${row + 1}-FORECAST.ETS.CONFINT($A${row + 1},${valuesRange.a1},${timelineRange.a1},${confidence},${seasonality},${completion},${aggregation})`,
      v: preview.lower[i] ?? null,
    });
    put(row, 4, {
      f: `$C${row + 1}+FORECAST.ETS.CONFINT($A${row + 1},${valuesRange.a1},${timelineRange.a1},${confidence},${seasonality},${completion},${aggregation})`,
      v: preview.upper[i] ?? null,
    });
  });
  const lastRow = preview.timeline.length + 1;
  copy.sheets[sheetId] = {
    id: sheetId,
    name: sheetName,
    rowCount: Math.max(1000, lastRow),
    columnCount: 26,
    cellData,
    mergeData: [],
    rowData: {},
    columnData: {
      '0': { w: 140 },
      '1': { w: 110 },
      '2': { w: 110 },
      '3': { w: 170 },
      '4': { w: 170 },
    },
    conditionalFormats: [],
    tables: [],
    outline: blankOutline(),
    hyperlinks: [],
    pageSetup: blankPageSetup(),
    showFormulas: false,
    dataValidations: [],
    charts: [
      sheetChartSchema.parse({
        id: `chart-${Date.now().toString(36)}`,
        name: 'Forecast',
        type: input.chartType ?? 'line',
        title: 'Forecast',
        categoriesRef: `$A$2:$A$${lastRow}`,
        series: [
          { name: 'Actual', valuesRef: `$B$2:$B$${lastRow}` },
          { name: 'Forecast', valuesRef: `$C$2:$C$${lastRow}` },
          { name: 'Lower Confidence Bound', valuesRef: `$D$2:$D$${lastRow}` },
          { name: 'Upper Confidence Bound', valuesRef: `$E$2:$E$${lastRow}` },
        ],
      }),
    ],
  };
  copy.sheetOrder.push(sheetId);
  return { workbook: withComputedValues(copy), sheetName, preview };
}
