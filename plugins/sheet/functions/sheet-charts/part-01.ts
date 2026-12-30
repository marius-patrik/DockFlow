/** Part 1 of 2 — split from ../sheet-charts.ts; entry re-exports all parts. */
import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import { formatA1Range, parseA1Range, type SheetRange } from '../sheet-a1-range';
import type {
  SheetChart,
  SheetChartSeries,
  SheetChartType,
  SheetWorkbook,
  SheetWorksheet,
} from '../sheet-model';

export const CHART_TYPES: SheetChartType[] = [
  'column',
  'columnStacked',
  'columnPercentStacked',
  'bar',
  'barStacked',
  'barPercentStacked',
  'line',
  'lineMarkers',
  'lineStacked',
  'linePercentStacked',
  'area',
  'areaStacked',
  'areaPercentStacked',
  'pie',
  'doughnut',
  'scatter',
  'scatterLines',
  'scatterSmooth',
  'histogram',
  'pareto',
];

export function chartFamily(type: SheetChartType): string {
  if (type.startsWith('column')) return 'column';
  if (type.startsWith('bar')) return 'bar';
  if (type.startsWith('line')) return 'line';
  if (type.startsWith('area')) return 'area';
  if (type.startsWith('scatter')) return 'scatter';
  // Histogram bins and Pareto bars render as columns; chartData
  // computes bins / sorted cumulative values server-side.
  if (type === 'histogram' || type === 'pareto') return 'column';
  return type;
}
export const isStacked = (type: SheetChartType) => type.includes('Stacked');
export const isPercentStacked = (type: SheetChartType) => type.includes('PercentStacked');

export function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}
export function sheetByName(
  workbook: SheetWorkbook,
  sheetName?: string | undefined,
): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
}
export function cellValue(sheet: SheetWorksheet, row: number, column: number): unknown {
  return sheet.cellData[String(row)]?.[String(column)]?.v ?? null;
}
export function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
export function rangeCells(sheet: SheetWorksheet, range: SheetRange): unknown[][] {
  const rows: unknown[][] = [];
  for (let r = range.startRow; r <= range.endRow; r++) {
    const row: unknown[] = [];
    for (let c = range.startColumn; c <= range.endColumn; c++) row.push(cellValue(sheet, r, c));
    rows.push(row);
  }
  return rows;
}
export function parseRange(text: string, what: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid ${what} range: ${text}`);
  if (range.endRow > 1_048_575 || range.endColumn > 16_383)
    throw new Error(`Range too large: ${text}`);
  return range;
}
export const ref = (range: SheetRange) => formatA1Range(range);
export const cellRef = (row: number, column: number) =>
  formatA1Range({ startRow: row, startColumn: column, endRow: row, endColumn: column });

/**
 * Derive series + categories from a source range the Excel way:
 * first row holds series names when it contains text, first column
 * holds category labels when its data cells contain text (mirrored
 * for series in rows).
 */
export function deriveSeries(
  sheet: SheetWorksheet,
  range: SheetRange,
  seriesIn: 'columns' | 'rows',
): { series: SheetChartSeries[]; categoriesRef?: string | undefined } {
  const grid = rangeCells(sheet, range);
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  if (!height || !width) throw new Error('Chart data range is empty');
  const textAt = (r: number, c: number) => typeof grid[r]?.[c] === 'string' && grid[r]?.[c] !== '';
  if (seriesIn === 'columns') {
    const hasHeaderRow =
      width > 1 ? grid[0]?.slice(1).some((_, i) => textAt(0, i + 1)) : textAt(0, 0);
    const firstDataRow = hasHeaderRow ? 1 : 0;
    const hasCategories =
      width > 1 &&
      grid
        .slice(firstDataRow)
        .some((_, i) => textAt(firstDataRow + i, 0) && !isNumber(grid[firstDataRow + i]?.[0]));
    const firstDataColumn = hasCategories ? 1 : 0;
    if (firstDataRow >= height || firstDataColumn >= width)
      throw new Error('Chart data range has no data cells');
    const series: SheetChartSeries[] = [];
    for (let c = firstDataColumn; c < width; c++) {
      series.push({
        nameRef: hasHeaderRow ? cellRef(range.startRow, range.startColumn + c) : undefined,
        name: hasHeaderRow ? undefined : `Series ${series.length + 1}`,
        valuesRef: ref({
          startRow: range.startRow + firstDataRow,
          endRow: range.endRow,
          startColumn: range.startColumn + c,
          endColumn: range.startColumn + c,
        }),
        hidden: false,
      });
    }
    return {
      series,
      categoriesRef: hasCategories
        ? ref({
            startRow: range.startRow + firstDataRow,
            endRow: range.endRow,
            startColumn: range.startColumn,
            endColumn: range.startColumn,
          })
        : undefined,
    };
  }
  const hasHeaderColumn =
    height > 1 ? grid.slice(1).some((_, i) => textAt(i + 1, 0)) : textAt(0, 0);
  const firstDataColumn = hasHeaderColumn ? 1 : 0;
  const hasCategories =
    height > 1 &&
    (grid[0]?.slice(firstDataColumn) ?? []).some(
      (_, i) => textAt(0, firstDataColumn + i) && !isNumber(grid[0]?.[firstDataColumn + i]),
    );
  const firstDataRow = hasCategories ? 1 : 0;
  if (firstDataRow >= height || firstDataColumn >= width)
    throw new Error('Chart data range has no data cells');
  const series: SheetChartSeries[] = [];
  for (let r = firstDataRow; r < height; r++) {
    series.push({
      nameRef: hasHeaderColumn ? cellRef(range.startRow + r, range.startColumn) : undefined,
      name: hasHeaderColumn ? undefined : `Series ${series.length + 1}`,
      valuesRef: ref({
        startRow: range.startRow + r,
        endRow: range.startRow + r,
        startColumn: range.startColumn + firstDataColumn,
        endColumn: range.endColumn,
      }),
      hidden: false,
    });
  }
  return {
    series,
    categoriesRef: hasCategories
      ? ref({
          startRow: range.startRow,
          endRow: range.startRow,
          startColumn: range.startColumn + firstDataColumn,
          endColumn: range.endColumn,
        })
      : undefined,
  };
}

export interface ChartInfo {
  id: string;
  name: string;
  sheetName: string;
  type: SheetChartType;
  title?: string | undefined;
  seriesCount: number;
  dataRange?: string | undefined;
}
export function chartInfo(sheet: SheetWorksheet, chart: SheetChart): ChartInfo {
  return {
    id: chart.id,
    name: chart.name,
    sheetName: sheet.name,
    type: chart.type,
    title: chart.title,
    seriesCount: chart.series.length,
    dataRange: chart.dataRange ? ref(chart.dataRange) : undefined,
  };
}
export function listCharts(workbook: SheetWorkbook): { charts: ChartInfo[] } {
  const charts: ChartInfo[] = [];
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (sheet) for (const chart of sheet.charts ?? []) charts.push(chartInfo(sheet, chart));
  }
  return { charts };
}

export function findChart(
  workbook: SheetWorkbook,
  chartId: string,
): { sheet: SheetWorksheet; chart: SheetChart; index: number } {
  for (const sheet of Object.values(workbook.sheets)) {
    const index = (sheet.charts ?? []).findIndex((c) => c.id === chartId || c.name === chartId);
    if (index >= 0) return { sheet, chart: sheet.charts[index] as SheetChart, index };
  }
  throw new Error(`Chart not found: ${chartId}`);
}

export function createChart(
  workbook: SheetWorkbook,
  input: {
    sheetName?: string | undefined;
    range: string;
    type?: SheetChartType | undefined;
    title?: string | undefined;
    seriesIn?: 'columns' | 'rows' | undefined;
    name?: string | undefined;
  },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const sheet = sheetByName(next, input.sheetName);
  const range = parseRange(input.range, 'data');
  const seriesIn = input.seriesIn ?? 'columns';
  const derived = deriveSeries(sheet, range, seriesIn);
  const existing = new Set(listCharts(next).charts.map((c) => c.name.toLowerCase()));
  let n = listCharts(next).charts.length + 1;
  let name = input.name?.trim() || `Chart ${n}`;
  while (existing.has(name.toLowerCase())) name = `Chart ${++n}`;
  const chart: SheetChart = {
    id: `chart-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    name,
    type: input.type ?? 'column',
    title: input.title,
    dataRange: range,
    seriesIn,
    categoriesRef: derived.categoriesRef,
    series: derived.series,
    legend: derived.series.length > 1 ? 'bottom' : 'none',
    dataLabels: {
      showValue: false,
      showCategory: false,
      showSeries: false,
      showPercent: false,
      showLeaderLines: false,
      position: 'outsideEnd',
    },
    gapWidth: 150,
    overlap: derived.series.length > 1 ? -27 : 0,
    doughnutHoleSize: 50,
    firstSliceAngle: 0,
    palette: 'colorful',
    majorGridlines: true,
    showHiddenData: false,
    emptyCells: 'gap',
    valueAxis: { logScale: false, reverse: false },
    trendline: {
      type: 'none',
      order: 2,
      period: 2,
      forecastForward: 0,
      forecastBackward: 0,
      displayEquation: false,
      displayRSquared: false,
    },
    errorBars: { kind: 'none', value: 0 },
    anchor: {
      row: range.endRow + 2,
      column: range.startColumn,
      width: 480,
      height: 288,
    },
  };
  sheet.charts = [...(sheet.charts ?? []), chart];
  return { workbook: next, chart: chartInfo(sheet, chart) };
}

/** Recommended Charts: Excel-style heuristics over the range shape. */
export function recommendedCharts(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined; range: string },
): { recommendations: { type: SheetChartType; reason: string }[] } {
  const sheet = sheetByName(workbook, input.sheetName);
  const range = parseRange(input.range, 'data');
  const { series, categoriesRef } = deriveSeries(sheet, range, 'columns');
  const values = series.map((s) => rangeCells(sheet, parseRange(s.valuesRef, 'values')).flat());
  const numeric = values.map((col) => col.filter(isNumber));
  const allPositive = numeric.every((col) => col.length > 0 && col.every((v) => v >= 0));
  const points = Math.max(...values.map((v) => v.length), 0);
  const out: { type: SheetChartType; reason: string }[] = [];
  if (series.length === 1 && allPositive && points >= 2 && points <= 8 && categoriesRef) {
    out.push({ type: 'pie', reason: 'single series of parts of a whole' });
    out.push({ type: 'doughnut', reason: 'single series of parts of a whole' });
  }
  if (!categoriesRef && series.length >= 2 && points >= 3)
    out.push({ type: 'scatter', reason: 'two numeric columns without categories' });
  if (points >= 8 || series.length >= 3)
    out.push({ type: 'line', reason: 'many points or series read best as a trend' });
  out.push({ type: 'column', reason: 'compare values across categories' });
  if (categoriesRef && points >= 6)
    out.push({ type: 'bar', reason: 'long category list reads best horizontally' });
  if (series.length > 1 && allPositive)
    out.push({ type: 'columnStacked', reason: 'series add up to a total per category' });
  const seen = new Set<string>();
  return {
    recommendations: out.filter((r) => !seen.has(r.type) && seen.add(r.type)),
  };
}

export type ChartPatch = PartialUndefined<
  Omit<SheetChart, 'id' | 'series' | 'dataRange' | 'categoriesRef'>
> & { categoriesRef?: string | undefined };

export function updateChart(
  workbook: SheetWorkbook,
  input: { chartId: string; patch: ChartPatch },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  const patch = omitUndefined(input.patch);
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new Error('Chart name cannot be blank');
    const clash = listCharts(next).charts.some(
      (c) => c.id !== chart.id && c.name.toLowerCase() === name.toLowerCase(),
    );
    if (clash) throw new Error(`A chart named ${name} already exists`);
    patch.name = name;
  }
  if (patch.titleRef) parseRange(patch.titleRef, 'title');
  if (patch.categoriesRef) parseRange(patch.categoriesRef, 'categories');
  Object.assign(chart, patch);
  chart.gapWidth = Math.min(500, Math.max(0, Math.round(chart.gapWidth)));
  chart.overlap = Math.min(100, Math.max(-100, Math.round(chart.overlap)));
  chart.doughnutHoleSize = Math.min(90, Math.max(0, Math.round(chart.doughnutHoleSize)));
  chart.firstSliceAngle = ((Math.round(chart.firstSliceAngle) % 360) + 360) % 360;
  chart.anchor.width = Math.min(4000, Math.max(80, Math.round(chart.anchor.width)));
  chart.anchor.height = Math.min(4000, Math.max(60, Math.round(chart.anchor.height)));
  return { workbook: next, chart: chartInfo(sheet, chart) };
}

export function deleteChart(
  workbook: SheetWorkbook,
  input: { chartId: string },
): { workbook: SheetWorkbook; deleted: string } {
  const next = clone(workbook);
  const { sheet, chart, index } = findChart(next, input.chartId);
  sheet.charts.splice(index, 1);
  return { workbook: next, deleted: chart.name };
}

/** Switch Row/Column: re-derive series from the source range flipped. */
export function switchChartRowColumn(
  workbook: SheetWorkbook,
  input: { chartId: string },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  if (!chart.dataRange) throw new Error('Chart has no source range to switch');
  chart.seriesIn = chart.seriesIn === 'columns' ? 'rows' : 'columns';
  const derived = deriveSeries(sheet, chart.dataRange, chart.seriesIn);
  chart.series = derived.series;
  chart.categoriesRef = derived.categoriesRef;
  return { workbook: next, chart: chartInfo(sheet, chart) };
}

export function addChartSeries(
  workbook: SheetWorkbook,
  input: {
    chartId: string;
    valuesRef: string;
    name?: string | undefined;
    nameRef?: string | undefined;
    categoriesRef?: string | undefined;
    color?: string | undefined;
  },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  parseRange(input.valuesRef, 'values');
  if (input.nameRef) parseRange(input.nameRef, 'series name');
  if (input.categoriesRef) parseRange(input.categoriesRef, 'categories');
  if (chart.series.length >= 255) throw new Error('A chart can hold at most 255 series');
  chart.series.push({
    name: input.name ?? (input.nameRef ? undefined : `Series ${chart.series.length + 1}`),
    nameRef: input.nameRef,
    valuesRef: input.valuesRef,
    categoriesRef: input.categoriesRef,
    color: input.color,
    hidden: false,
  });
  return { workbook: next, chart: chartInfo(sheet, chart) };
}

export function setChartSeries(
  workbook: SheetWorkbook,
  input: { chartId: string; index: number; patch: PartialUndefined<SheetChartSeries> },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  const series = chart.series[input.index];
  if (!series) throw new Error(`Series index out of range: ${input.index}`);
  if (input.patch.valuesRef) parseRange(input.patch.valuesRef, 'values');
  if (input.patch.nameRef) parseRange(input.patch.nameRef, 'series name');
  if (input.patch.categoriesRef) parseRange(input.patch.categoriesRef, 'categories');
  Object.assign(series, omitUndefined(input.patch));
  return { workbook: next, chart: chartInfo(sheet, chart) };
}

export function removeChartSeries(
  workbook: SheetWorkbook,
  input: { chartId: string; index: number },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  if (!chart.series[input.index]) throw new Error(`Series index out of range: ${input.index}`);
  if (chart.series.length === 1) throw new Error('A chart needs at least one series');
  chart.series.splice(input.index, 1);
  return { workbook: next, chart: chartInfo(sheet, chart) };
}

/* ------------------------------------------------------------------ */
/* Server-side chart computation                                       */
/* ------------------------------------------------------------------ */

export interface ChartSeriesData {
  name: string;
  color: string;
  /** Per-point colours (pie/doughnut vary by point). */
  pointColors?: string[] | undefined;
  values: (number | null)[];
  /** Share of the category total (percent-stacked / pie); histogram bin share; Pareto cumulative share. */
  percents: (number | null)[];
  /** Per-point error-bar magnitude (+/-), when enabled. */
  errorBars?: (number | null)[] | undefined;
  trendline?:
    | {
        points: { x: number; y: number }[];
        equation?: string | undefined;
        rSquared?: number | undefined;
      }
    | undefined;
}
export interface ChartData {
  id: string;
  name: string;
  type: SheetChartType;
  title?: string | undefined;
  categoryAxisTitle?: string | undefined;
  valueAxisTitle?: string | undefined;
  categories: string[];
  series: ChartSeriesData[];
  axis: {
    min: number;
    max: number;
    step: number;
    ticks: number[];
    logScale: boolean;
    reverse: boolean;
  };
  legend: SheetChart['legend'];
  dataLabels: SheetChart['dataLabels'];
  gapWidth: number;
  overlap: number;
  doughnutHoleSize: number;
  firstSliceAngle: number;
  majorGridlines: boolean;
  anchor: SheetChart['anchor'];
}

export function shade(hex: string, amount: number): string {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mixed = channels.map((c) =>
    Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount)),
  );
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
export function paletteColors(workbook: SheetWorkbook, chart: SheetChart, count: number): string[] {
  const accents = [
    workbook.theme.colors.accent1,
    workbook.theme.colors.accent2,
    workbook.theme.colors.accent3,
    workbook.theme.colors.accent4,
    workbook.theme.colors.accent5,
    workbook.theme.colors.accent6,
  ];
  return Array.from({ length: count }, (_, i) =>
    chart.palette === 'monochromatic'
      ? shade(accents[0] as string, [0, 0.35, -0.25, 0.6, -0.45, 0.8][i % 6] as number)
      : (accents[i % accents.length] as string),
  );
}

/** Excel nice-number axis: 1/2/5 x 10^n steps covering the data. */
export function niceAxis(
  dataMin: number,
  dataMax: number,
  options: {
    min?: number | undefined;
    max?: number | undefined;
    majorUnit?: number | undefined;
    logScale?: boolean | undefined;
  } = {},
): { min: number; max: number; step: number; ticks: number[] } {
  if (options.logScale) {
    const lo = Math.floor(Math.log10(Math.max(options.min ?? dataMin, 1e-9)));
    const hi = Math.ceil(Math.log10(Math.max(options.max ?? dataMax, 10 ** (lo + 1))));
    const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => 10 ** (lo + i));
    return { min: 10 ** lo, max: 10 ** hi, step: 10, ticks };
  }
  let min = options.min ?? Math.min(0, dataMin);
  let max = options.max ?? Math.max(0, dataMax);
  if (min === max) max = min + 1;
  const rawStep = options.majorUnit ?? (max - min) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step =
    options.majorUnit ?? ([1, 2, 5, 10].find((m) => m * magnitude >= rawStep) ?? 10) * magnitude;
  if (options.min === undefined) min = Math.floor(min / step) * step;
  if (options.max === undefined) max = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 1e9 && ticks.length < 1000; v += step)
    ticks.push(Math.round(v / step) * step);
  return { min, max, step, ticks };
}

export function linearRegression(points: { x: number; y: number }[]) {
  const n = points.length;
  const meanX = points.reduce((a, p) => a + p.x, 0) / n;
  const meanY = points.reduce((a, p) => a + p.y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const p of points) {
    sxy += (p.x - meanX) * (p.y - meanY);
    sxx += (p.x - meanX) ** 2;
    syy += (p.y - meanY) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = meanY - slope * meanX;
  const rSquared = sxx === 0 || syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  return { slope, intercept, rSquared };
}
export const fmt = (v: number) => String(Math.round(v * 10000) / 10000);
