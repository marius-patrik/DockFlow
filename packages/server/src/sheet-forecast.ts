import {
  blankOutline,
  blankPageSetup,
  columnLetters,
  type SheetWorkbook,
  sheetChartSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { type CellValue, SheetCalculator, withComputedValues } from './sheet-calc';
import { parseSheetRef } from './parse-sheet-ref';

/**
 * Data > Forecast (slice 21, .agents/requirements/sheet-forecast.md): additive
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

/**
 * Fit cache: a forecast sheet holds one FORECAST.ETS formula per row
 * over identical ranges, so identical inputs must not refit (or rescan
 * seasonality) per cell. Bounded; keyed by exact series + options.
 */
export const fitCache = new Map<string, { series: PreparedSeries; fit: EtsFit }>();

export interface ForecastSheetInput extends ForecastOptions {
  timelineRange: string;
  valuesRange: string;
  /** Steps to forecast past the end of history (default: 25% of history). */
  horizon?: number | undefined;
  /** First timeline point to show as forecast instead of actual. */
  forecastStart?: number | undefined;
  chartType?: 'line' | 'column' | undefined;
}

export interface RangeRef {
  sheetId: string;
  sheetName: string;
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
  a1: string;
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
