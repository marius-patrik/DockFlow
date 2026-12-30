/**
 * Document charts (Word parity §3 Insert > Illustrations > Charts).
 * Pure engine shared by the editor bar, the node view and server
 * `document.insert.chart*` (auto-MCP): type catalogue, model
 * normalisation, data-sheet operations, statistics (trendline,
 * quartiles, histogram) and deterministic SVG rendering.
 * Contract: .agents/notes/requirements/document-charts.md.
 */

export const CHART_CATEGORIES = [
  'column',
  'bar',
  'line',
  'area',
  'pie',
  'scatter',
  'statistical',
  'hierarchy',
  'other',
] as const;
export type ChartCategory = (typeof CHART_CATEGORIES)[number];

export interface ChartTypeEntry {
  id: string;
  category: ChartCategory;
}

export const CHART_TYPES: ChartTypeEntry[] = [
  { id: 'column', category: 'column' },
  { id: 'column-stacked', category: 'column' },
  { id: 'column-percent', category: 'column' },
  { id: 'bar', category: 'bar' },
  { id: 'bar-stacked', category: 'bar' },
  { id: 'bar-percent', category: 'bar' },
  { id: 'line', category: 'line' },
  { id: 'line-markers', category: 'line' },
  { id: 'area', category: 'area' },
  { id: 'area-stacked', category: 'area' },
  { id: 'area-percent', category: 'area' },
  { id: 'pie', category: 'pie' },
  { id: 'doughnut', category: 'pie' },
  { id: 'scatter', category: 'scatter' },
  { id: 'bubble', category: 'scatter' },
  { id: 'radar', category: 'other' },
  { id: 'histogram', category: 'statistical' },
  { id: 'box-whisker', category: 'statistical' },
  { id: 'waterfall', category: 'statistical' },
  { id: 'funnel', category: 'statistical' },
  { id: 'treemap', category: 'hierarchy' },
  { id: 'sunburst', category: 'hierarchy' },
  { id: 'stock', category: 'other' },
  { id: 'surface', category: 'other' },
  { id: 'map', category: 'other' },
  { id: 'combo', category: 'other' },
];

export const CHART_COLOUR_SCHEMES: { id: string; colours: string[] }[] = [
  {
    id: 'colourful',
    colours: [
      '#4472c4',
      '#ed7d31',
      '#a5a5a5',
      '#ffc000',
      '#5b9bd5',
      '#70ad47',
      '#264478',
      '#9e480e',
    ],
  },
  {
    id: 'monochromatic',
    colours: [
      '#2f5597',
      '#5b9bd5',
      '#9dc3e6',
      '#bdd7ee',
      '#1f3864',
      '#7fa8d7',
      '#c9d9ee',
      '#3a6ea5',
    ],
  },
  {
    id: 'warm',
    colours: [
      '#c55a11',
      '#ed7d31',
      '#f4b183',
      '#bf8f00',
      '#a4262c',
      '#e36c0a',
      '#ffc000',
      '#843c0c',
    ],
  },
  {
    id: 'green',
    colours: [
      '#548235',
      '#70ad47',
      '#a9d08e',
      '#375623',
      '#7f9c5a',
      '#c6e0b4',
      '#2e5b33',
      '#95b47a',
    ],
  },
  {
    id: 'greyscale',
    colours: [
      '#404040',
      '#808080',
      '#bfbfbf',
      '#262626',
      '#595959',
      '#a6a6a6',
      '#333333',
      '#d9d9d9',
    ],
  },
];

export const CHART_STYLES = ['simple', 'polished', 'intense', 'outline'] as const;
export type ChartStyle = (typeof CHART_STYLES)[number];

export const CHART_QUICK_LAYOUTS = [
  'layout-1',
  'layout-2',
  'layout-3',
  'layout-4',
  'layout-5',
  'layout-6',
] as const;

export type ChartLegend = 'none' | 'bottom' | 'top' | 'right' | 'left';
export type ChartDataLabels = 'none' | 'value' | 'percent' | 'category';
export type ChartTrendline = 'none' | 'linear' | 'moving-average';
export type ChartNumberFormat = 'general' | '0' | '0.0' | '0%' | 'currency';

export interface ChartSeries {
  id: string;
  name: string;
  values: number[];
  colour: string;
  hidden: boolean;
  kind: 'column' | 'line';
  axis: 'primary' | 'secondary';
  smoothing: boolean;
  explosion: number;
}

export interface DocumentChart {
  typeId: string;
  title: string;
  categories: string[];
  series: ChartSeries[];
  hiddenCategories: boolean[];
  widthCm: number;
  heightCm: number;
  colourSchemeId: string;
  styleId: ChartStyle;
  legend: ChartLegend;
  dataLabels: ChartDataLabels;
  dataTable: boolean;
  gridlines: boolean;
  trendline: ChartTrendline;
  errorBarsPercent: number;
  axisTitleX: string;
  axisTitleY: string;
  valueMin: number | null;
  valueMax: number | null;
  majorUnit: number | null;
  numberFormat: ChartNumberFormat;
  gapWidthPercent: number;
  overlapPercent: number;
  linkSource: string;
  altText: string;
}

const MAX_CATEGORIES = 24;
const MAX_SERIES = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteNumber(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? clamp(n, -1e9, 1e9) : fallback;
}

function text(value: unknown, fallback: string, cap = 120): string {
  return typeof value === 'string' && value.trim() ? value.slice(0, cap) : fallback;
}

function hexColour(value: unknown): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : '';
}

export function chartSchemeColours(id: string): string[] {
  return (
    CHART_COLOUR_SCHEMES.find((scheme) => scheme.id === id)?.colours ??
    CHART_COLOUR_SCHEMES[0]?.colours ??
    []
  );
}

export function seriesColour(chart: DocumentChart, seriesIndex: number): string {
  const explicit = chart.series[seriesIndex]?.colour;
  if (explicit) return explicit;
  const colours = chartSchemeColours(chart.colourSchemeId);
  return colours[seriesIndex % colours.length] ?? '';
}

export function categoryColour(chart: DocumentChart, categoryIndex: number): string {
  const colours = chartSchemeColours(chart.colourSchemeId);
  return colours[categoryIndex % colours.length] ?? '';
}

const SAMPLE_CATEGORIES = ['Q1', 'Q2', 'Q3', 'Q4'];
const SAMPLE_SERIES: { name: string; values: number[] }[] = [
  { name: 'Series 1', values: [4.3, 2.5, 3.5, 4.5] },
  { name: 'Series 2', values: [2.4, 4.4, 1.8, 2.8] },
  { name: 'Series 3', values: [2, 2, 3, 5] },
];

export function defaultChart(typeId: string): DocumentChart {
  const stock = typeId === 'stock';
  return normalizeChart({
    typeId,
    title: 'Chart Title',
    categories: SAMPLE_CATEGORIES,
    series: stock
      ? [
          { name: 'Open', values: [10, 12, 11, 13] },
          { name: 'High', values: [13, 14, 13, 15] },
          { name: 'Low', values: [9, 11, 10, 12] },
          { name: 'Close', values: [12, 11, 13, 14] },
        ]
      : SAMPLE_SERIES,
    legend: 'bottom',
    gridlines: true,
  });
}

export function normalizeChart(raw: unknown): DocumentChart {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const typeId = CHART_TYPES.some((entry) => entry.id === input.typeId)
    ? (input.typeId as string)
    : 'column';
  const rawCategories = Array.isArray(input.categories) ? input.categories : SAMPLE_CATEGORIES;
  const categories = rawCategories
    .slice(0, MAX_CATEGORIES)
    .map((entry, index) => text(entry, `Category ${index + 1}`, 60));
  if (categories.length === 0) categories.push('Category 1');
  const rawSeries =
    Array.isArray(input.series) && input.series.length > 0 ? input.series : SAMPLE_SERIES;
  const series: ChartSeries[] = rawSeries.slice(0, MAX_SERIES).map((entry, index) => {
    const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const values = Array.isArray(item.values) ? item.values : [];
    return {
      id: text(item.id, `series-${index + 1}`, 40),
      name: text(item.name, `Series ${index + 1}`, 60),
      values: categories.map((_, categoryIndex) => finiteNumber(values[categoryIndex], 0)),
      colour: hexColour(item.colour),
      hidden: item.hidden === true,
      kind: item.kind === 'line' ? 'line' : 'column',
      axis: item.axis === 'secondary' ? 'secondary' : 'primary',
      smoothing: item.smoothing === true,
      explosion: clamp(finiteNumber(item.explosion, 0), 0, 100),
    };
  });
  const rawHidden = Array.isArray(input.hiddenCategories) ? input.hiddenCategories : [];
  const legend = ['none', 'bottom', 'top', 'right', 'left'].includes(input.legend as string)
    ? (input.legend as ChartLegend)
    : 'bottom';
  const dataLabels = ['none', 'value', 'percent', 'category'].includes(input.dataLabels as string)
    ? (input.dataLabels as ChartDataLabels)
    : 'none';
  const trendline = ['none', 'linear', 'moving-average'].includes(input.trendline as string)
    ? (input.trendline as ChartTrendline)
    : 'none';
  const numberFormat = ['general', '0', '0.0', '0%', 'currency'].includes(
    input.numberFormat as string,
  )
    ? (input.numberFormat as ChartNumberFormat)
    : 'general';
  const nullable = (value: unknown): number | null =>
    value === null || value === undefined || value === '' ? null : finiteNumber(value, 0);
  return {
    typeId,
    title: typeof input.title === 'string' ? input.title.slice(0, 120) : 'Chart Title',
    categories,
    series,
    hiddenCategories: categories.map((_, index) => rawHidden[index] === true),
    widthCm: clamp(finiteNumber(input.widthCm, 15), 4, 40),
    heightCm: clamp(finiteNumber(input.heightCm, 9), 3, 30),
    colourSchemeId: CHART_COLOUR_SCHEMES.some((scheme) => scheme.id === input.colourSchemeId)
      ? (input.colourSchemeId as string)
      : 'colourful',
    styleId: CHART_STYLES.includes(input.styleId as ChartStyle)
      ? (input.styleId as ChartStyle)
      : 'simple',
    legend,
    dataLabels,
    dataTable: input.dataTable === true,
    gridlines: input.gridlines !== false,
    trendline,
    errorBarsPercent: clamp(finiteNumber(input.errorBarsPercent, 0), 0, 100),
    axisTitleX: typeof input.axisTitleX === 'string' ? input.axisTitleX.slice(0, 80) : '',
    axisTitleY: typeof input.axisTitleY === 'string' ? input.axisTitleY.slice(0, 80) : '',
    valueMin: nullable(input.valueMin),
    valueMax: nullable(input.valueMax),
    majorUnit: nullable(input.majorUnit),
    numberFormat,
    gapWidthPercent: clamp(finiteNumber(input.gapWidthPercent, 150), 0, 500),
    overlapPercent: clamp(finiteNumber(input.overlapPercent, -27), -100, 100),
    linkSource: typeof input.linkSource === 'string' ? input.linkSource.slice(0, 512) : '',
    altText: typeof input.altText === 'string' ? input.altText.slice(0, 300) : '',
  };
}

export function changeChartType(chart: DocumentChart, typeId: string): DocumentChart {
  return normalizeChart({ ...chart, typeId });
}

export function visibleCategories(chart: DocumentChart): number[] {
  return chart.categories
    .map((_, index) => index)
    .filter((index) => !chart.hiddenCategories[index]);
}

export function visibleSeries(chart: DocumentChart): ChartSeries[] {
  return chart.series.filter((series) => !series.hidden);
}

/** Quick Layout element presets (Word Chart Design > Quick Layout). */
export function applyChartQuickLayout(chart: DocumentChart, layoutId: string): DocumentChart {
  const presets: Record<string, Partial<DocumentChart>> = {
    'layout-1': { legend: 'bottom', dataLabels: 'none', dataTable: false, gridlines: true },
    'layout-2': { legend: 'right', dataLabels: 'value', dataTable: false, gridlines: false },
    'layout-3': { legend: 'none', dataLabels: 'percent', dataTable: false, gridlines: true },
    'layout-4': { legend: 'bottom', dataLabels: 'none', dataTable: true, gridlines: false },
    'layout-5': { legend: 'top', dataLabels: 'category', dataTable: false, gridlines: true },
    'layout-6': { legend: 'none', dataLabels: 'value', dataTable: true, gridlines: false },
  };
  return normalizeChart({ ...chart, ...(presets[layoutId] ?? presets['layout-1']) });
}

/* ---- data-sheet operations ---- */

export function setChartCell(
  chart: DocumentChart,
  seriesIndex: number,
  categoryIndex: number,
  value: number,
): DocumentChart {
  const series = chart.series.map((entry, index) =>
    index === seriesIndex
      ? {
          ...entry,
          values: entry.values.map((cell, cellIndex) =>
            cellIndex === categoryIndex ? finiteNumber(value, 0) : cell,
          ),
        }
      : entry,
  );
  return normalizeChart({ ...chart, series });
}

export function addChartCategory(chart: DocumentChart): DocumentChart {
  return normalizeChart({
    ...chart,
    categories: [...chart.categories, `Category ${chart.categories.length + 1}`],
    series: chart.series.map((entry) => ({ ...entry, values: [...entry.values, 0] })),
    hiddenCategories: [...chart.hiddenCategories, false],
  });
}

export function removeChartCategory(chart: DocumentChart, categoryIndex: number): DocumentChart {
  if (chart.categories.length <= 1) return chart;
  return normalizeChart({
    ...chart,
    categories: chart.categories.filter((_, index) => index !== categoryIndex),
    series: chart.series.map((entry) => ({
      ...entry,
      values: entry.values.filter((_, index) => index !== categoryIndex),
    })),
    hiddenCategories: chart.hiddenCategories.filter((_, index) => index !== categoryIndex),
  });
}

export function addChartSeries(chart: DocumentChart): DocumentChart {
  return normalizeChart({
    ...chart,
    series: [
      ...chart.series,
      {
        id: `series-${chart.series.length + 1}-${chart.categories.length}`,
        name: `Series ${chart.series.length + 1}`,
        values: chart.categories.map(() => 0),
      },
    ],
  });
}

export function removeChartSeries(chart: DocumentChart, seriesIndex: number): DocumentChart {
  if (chart.series.length <= 1) return chart;
  return normalizeChart({
    ...chart,
    series: chart.series.filter((_, index) => index !== seriesIndex),
  });
}

/**
 * Parse pasted/linked sheet text: first row is series names (first
 * cell ignored), following rows are category + values. Tabs or
 * commas separate; JSON arrays of rows are accepted too.
 */
export function parseChartDataText(source: string): {
  categories: string[];
  series: { name: string; values: number[] }[];
} | null {
  const trimmed = source.trim();
  if (!trimmed) return null;
  let rows: string[][];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed)) return null;
      rows = parsed.map((row) =>
        Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : [String(row ?? '')],
      );
    } catch {
      // Not JSON chart data: the caller falls back to delimited rows.
      return null;
    }
  } else {
    const separator = trimmed.includes('\t') ? '\t' : ',';
    rows = source
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => line.split(separator).map((cell) => cell.trim().replace(/^"|"$/g, '')));
  }
  if (rows.length < 2 || rows[0]!.length < 2) return null;
  const seriesNames = rows[0]!.slice(1, MAX_SERIES + 1);
  const dataRows = rows.slice(1, MAX_CATEGORIES + 1);
  return {
    categories: dataRows.map((row, index) => row[0] || `Category ${index + 1}`),
    series: seriesNames.map((name, seriesIndex) => ({
      name: name || `Series ${seriesIndex + 1}`,
      values: dataRows.map((row) => finiteNumber(row[seriesIndex + 1]?.replace(',', '.'), 0)),
    })),
  };
}

export function chartDataToText(chart: DocumentChart): string {
  const header = ['', ...chart.series.map((series) => series.name)].join('\t');
  const rows = chart.categories.map((category, categoryIndex) =>
    [category, ...chart.series.map((series) => String(series.values[categoryIndex] ?? 0))].join(
      '\t',
    ),
  );
  return [header, ...rows].join('\n');
}

export function chartToText(chart: DocumentChart): string {
  return [chart.title || 'Chart', chartDataToText(chart)].join('\n');
}

export function chartBoxStyle(chart: DocumentChart): string {
  return `width:${chart.widthCm}cm;max-width:100%;height:${chart.heightCm}cm;margin:0.2cm auto;`;
}

/* ---- statistics ---- */

export function linearRegression(values: number[]): { slope: number; intercept: number } {
  const n = values.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let denominator = 0;
  values.forEach((value, index) => {
    numerator += (index - meanX) * (value - meanY);
    denominator += (index - meanX) ** 2;
  });
  const slope = denominator === 0 ? 0 : numerator / denominator;
  return { slope, intercept: meanY - slope * meanX };
}

export function movingAverage(values: number[], period = 2): number[] {
  return values.map((_, index) => {
    const start = Math.max(0, index - period + 1);
    const slice = values.slice(start, index + 1);
    return slice.reduce((sum, value) => sum + value, 0) / slice.length;
  });
}

export function trendlineValues(chart: DocumentChart, values: number[]): number[] {
  if (chart.trendline === 'linear') {
    const { slope, intercept } = linearRegression(values);
    return values.map((_, index) => intercept + slope * index);
  }
  if (chart.trendline === 'moving-average') return movingAverage(values);
  return [];
}

export interface BoxStats {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

export function boxStats(values: number[]): BoxStats {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return { min: 0, q1: 0, median: 0, q3: 0, max: 0 };
  const at = (fraction: number) => {
    const position = fraction * (sorted.length - 1);
    const low = Math.floor(position);
    const high = Math.ceil(position);
    return (sorted[low] ?? 0) + ((sorted[high] ?? 0) - (sorted[low] ?? 0)) * (position - low);
  };
  return {
    min: sorted[0] ?? 0,
    q1: at(0.25),
    median: at(0.5),
    q3: at(0.75),
    max: sorted.at(-1) ?? 0,
  };
}

export function histogramBins(
  values: number[],
  binCount = 8,
): { from: number; to: number; count: number }[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = max === min ? 1 : (max - min) / binCount;
  return Array.from({ length: binCount }, (_, index) => {
    const from = min + index * width;
    const to = from + width;
    const count = values.filter(
      (value) => value >= from && (index === binCount - 1 ? value <= to : value < to),
    ).length;
    return { from, to, count };
  });
}

export function formatChartNumber(value: number, format: ChartNumberFormat): string {
  if (format === '0') return String(Math.round(value));
  if (format === '0.0') return value.toFixed(1);
  if (format === '0%') return `${Math.round(value * 100)}%`;
  if (format === 'currency')
    return `€${value.toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
  return String(Math.round(value * 100) / 100);
}

/** Nice axis ticks covering [min, max] with a 1/2/5×10^k step. */
export function axisTicks(min: number, max: number, majorUnit: number | null): number[] {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  let step = majorUnit && majorUnit > 0 ? majorUnit : 0;
  if (!step) {
    const raw = (max - min) / 5;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    step =
      [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= raw) ??
      magnitude * 10;
  }
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let tick = start; tick <= max + step / 2 && ticks.length < 40; tick += step) {
    ticks.push(Math.round(tick * 1e6) / 1e6);
  }
  return ticks;
}
