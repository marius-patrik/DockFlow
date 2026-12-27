/**
 * Document charts (Word parity §3 Insert > Illustrations > Charts).
 * Pure engine shared by the editor bar, the node view and server
 * `document.insert.chart*` (auto-MCP): type catalogue, model
 * normalisation, data-sheet operations, statistics (trendline,
 * quartiles, histogram) and deterministic SVG rendering.
 * Contract: docs/plans/document-charts.md.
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

function schemeColours(id: string): string[] {
  return (CHART_COLOUR_SCHEMES.find((scheme) => scheme.id === id) ?? CHART_COLOUR_SCHEMES[0])
    .colours;
}

export function seriesColour(chart: DocumentChart, seriesIndex: number): string {
  const explicit = chart.series[seriesIndex]?.colour;
  if (explicit) return explicit;
  const colours = schemeColours(chart.colourSchemeId);
  return colours[seriesIndex % colours.length];
}

export function categoryColour(chart: DocumentChart, categoryIndex: number): string {
  const colours = schemeColours(chart.colourSchemeId);
  return colours[categoryIndex % colours.length];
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
      return null;
    }
  } else {
    const separator = trimmed.includes('\t') ? '\t' : ',';
    rows = source
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => line.split(separator).map((cell) => cell.trim().replace(/^"|"$/g, '')));
  }
  if (rows.length < 2 || rows[0].length < 2) return null;
  const seriesNames = rows[0].slice(1, MAX_SERIES + 1);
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
    return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
  };
  return { min: sorted[0], q1: at(0.25), median: at(0.5), q3: at(0.75), max: sorted.at(-1) ?? 0 };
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

/* ---- SVG rendering ---- */

const W = 640;
const H = 400;

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function num(value: number): string {
  return String(Math.round(value * 10) / 10);
}

interface Plot {
  x: number;
  y: number;
  w: number;
  h: number;
}

function fillFor(chart: DocumentChart, colour: string, index: number): string {
  if (chart.styleId === 'outline') return `fill="#ffffff" stroke="${colour}" stroke-width="2"`;
  if (chart.styleId === 'polished') return `fill="url(#chart-grad-${index % 8})"`;
  if (chart.styleId === 'intense') return `fill="${colour}"`;
  return `fill="${colour}" fill-opacity="0.88"`;
}

function labelText(
  chart: DocumentChart,
  x: number,
  y: number,
  value: number,
  category: string,
  total: number,
  anchor = 'middle',
): string {
  if (chart.dataLabels === 'none') return '';
  const content =
    chart.dataLabels === 'percent'
      ? `${total === 0 ? 0 : Math.round((value / total) * 100)}%`
      : chart.dataLabels === 'category'
        ? category
        : formatChartNumber(value, chart.numberFormat);
  return `<text x="${num(x)}" y="${num(y)}" font-size="10" text-anchor="${anchor}" fill="#333">${esc(content)}</text>`;
}

function errorBar(
  chart: DocumentChart,
  x: number,
  yTop: number,
  yBottom: number,
  colour: string,
): string {
  if (chart.errorBarsPercent <= 0) return '';
  return `<path d="M ${num(x - 4)} ${num(yTop)} H ${num(x + 4)} M ${num(x)} ${num(yTop)} V ${num(yBottom)} M ${num(x - 4)} ${num(yBottom)} H ${num(x + 4)}" stroke="${colour}" stroke-width="1.2" fill="none"/>`;
}

function domainFor(chart: DocumentChart, values: number[], includeZero: boolean): [number, number] {
  let min = Math.min(...values, includeZero ? 0 : Number.POSITIVE_INFINITY);
  let max = Math.max(...values, includeZero ? 0 : Number.NEGATIVE_INFINITY);
  if (!Number.isFinite(min)) min = 0;
  if (!Number.isFinite(max)) max = 1;
  if (chart.valueMin !== null) min = chart.valueMin;
  if (chart.valueMax !== null) max = chart.valueMax;
  if (min === max) max = min + 1;
  return [min, max];
}

function axesSvg(
  chart: DocumentChart,
  plot: Plot,
  ticks: number[],
  scale: (value: number) => number,
  categoryLabels: { x: number; label: string }[],
  horizontal = false,
): string {
  const parts: string[] = [];
  for (const tick of ticks) {
    const pos = scale(tick);
    if (horizontal) {
      if (chart.gridlines)
        parts.push(
          `<line x1="${num(pos)}" y1="${plot.y}" x2="${num(pos)}" y2="${plot.y + plot.h}" stroke="#e3e3e3"/>`,
        );
      parts.push(
        `<text x="${num(pos)}" y="${plot.y + plot.h + 14}" font-size="10" text-anchor="middle" fill="#555">${esc(formatChartNumber(tick, chart.numberFormat))}</text>`,
      );
    } else {
      if (chart.gridlines)
        parts.push(
          `<line x1="${plot.x}" y1="${num(pos)}" x2="${plot.x + plot.w}" y2="${num(pos)}" stroke="#e3e3e3"/>`,
        );
      parts.push(
        `<text x="${plot.x - 6}" y="${num(pos + 3)}" font-size="10" text-anchor="end" fill="#555">${esc(formatChartNumber(tick, chart.numberFormat))}</text>`,
      );
    }
  }
  parts.push(
    `<line x1="${plot.x}" y1="${plot.y + plot.h}" x2="${plot.x + plot.w}" y2="${plot.y + plot.h}" stroke="#999"/>`,
  );
  if (!horizontal) {
    parts.push(
      `<line x1="${plot.x}" y1="${plot.y}" x2="${plot.x}" y2="${plot.y + plot.h}" stroke="#999"/>`,
    );
    for (const entry of categoryLabels) {
      parts.push(
        `<text x="${num(entry.x)}" y="${plot.y + plot.h + 14}" font-size="10" text-anchor="middle" fill="#333">${esc(entry.label)}</text>`,
      );
    }
  }
  if (chart.axisTitleX) {
    parts.push(
      `<text x="${plot.x + plot.w / 2}" y="${plot.y + plot.h + 30}" font-size="11" text-anchor="middle" fill="#333">${esc(chart.axisTitleX)}</text>`,
    );
  }
  if (chart.axisTitleY) {
    parts.push(
      `<text x="14" y="${plot.y + plot.h / 2}" font-size="11" text-anchor="middle" fill="#333" transform="rotate(-90 14 ${plot.y + plot.h / 2})">${esc(chart.axisTitleY)}</text>`,
    );
  }
  return parts.join('');
}

function smoothPath(points: { x: number; y: number }[], smoothing: boolean): string {
  if (points.length === 0) return '';
  if (!smoothing || points.length < 3) {
    return points
      .map((point, index) => `${index === 0 ? 'M' : 'L'} ${num(point.x)} ${num(point.y)}`)
      .join(' ');
  }
  let path = `M ${num(points[0].x)} ${num(points[0].y)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const prev = points[Math.max(0, index - 1)];
    const current = points[index];
    const next = points[index + 1];
    const after = points[Math.min(points.length - 1, index + 2)];
    const c1x = current.x + (next.x - prev.x) / 6;
    const c1y = current.y + (next.y - prev.y) / 6;
    const c2x = next.x - (after.x - current.x) / 6;
    const c2y = next.y - (after.y - current.y) / 6;
    path += ` C ${num(c1x)} ${num(c1y)}, ${num(c2x)} ${num(c2y)}, ${num(next.x)} ${num(next.y)}`;
  }
  return path;
}

function cartesianSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const type = chart.typeId;
  const horizontal = type.startsWith('bar');
  const stacked = type.includes('stacked') || type.includes('percent');
  const percent = type.includes('percent');
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + Math.abs(series.values[catIndex] ?? 0), 0),
  );
  const valueOf = (series: ChartSeries, catIndex: number, position: number) => {
    const raw = series.values[catIndex] ?? 0;
    return percent ? (totals[position] === 0 ? 0 : raw / totals[position]) : raw;
  };
  const allValues: number[] = [];
  if (type === 'histogram') {
    const bins = histogramBins(
      seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
    );
    allValues.push(...bins.map((bin) => bin.count));
  } else if (type === 'box-whisker') {
    for (const series of seriesList) {
      const stats = boxStats(cats.map((c) => series.values[c] ?? 0));
      allValues.push(stats.min, stats.max);
    }
  } else if (type === 'waterfall') {
    let running = 0;
    for (const catIndex of cats) {
      running += seriesList[0]?.values[catIndex] ?? 0;
      allValues.push(running);
    }
  } else if (stacked) {
    cats.forEach((catIndex, position) => {
      allValues.push(
        percent ? 1 : seriesList.reduce((sum, series) => sum + (series.values[catIndex] ?? 0), 0),
      );
      void position;
    });
  } else {
    for (const series of seriesList) {
      if (type === 'combo' && series.axis === 'secondary') continue;
      for (const catIndex of cats) allValues.push(series.values[catIndex] ?? 0);
    }
  }
  const [min, max] = domainFor(chart, allValues, type !== 'box-whisker' && type !== 'stock');
  const ticks = axisTicks(min, max, chart.majorUnit);
  const scaleY = (value: number) => plot.y + plot.h - ((value - min) / (max - min)) * plot.h;
  const scaleX = (value: number) => plot.x + ((value - min) / (max - min)) * plot.w;
  const band = (horizontal ? plot.h : plot.w) / Math.max(1, cats.length);
  const centre = (position: number) => (horizontal ? plot.y : plot.x) + band * (position + 0.5);
  const parts: string[] = [
    axesSvg(
      chart,
      plot,
      ticks,
      horizontal ? scaleX : scaleY,
      cats.map((catIndex, position) => ({
        x: centre(position),
        label: chart.categories[catIndex],
      })),
      horizontal,
    ),
  ];
  if (horizontal) {
    cats.forEach((catIndex, position) => {
      parts.push(
        `<text x="${plot.x - 6}" y="${num(centre(position) + 3)}" font-size="10" text-anchor="end" fill="#333">${esc(chart.categories[catIndex])}</text>`,
      );
    });
  }
  const zeroY = scaleY(clamp(0, min, max));
  const zeroX = scaleX(clamp(0, min, max));

  if (type === 'histogram') {
    const bins = histogramBins(
      seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
    );
    const binBand = plot.w / Math.max(1, bins.length);
    bins.forEach((bin, index) => {
      const x = plot.x + index * binBand;
      const y = scaleY(bin.count);
      parts.push(
        `<rect x="${num(x + 1)}" y="${num(y)}" width="${num(binBand - 2)}" height="${num(zeroY - y)}" ${fillFor(chart, seriesColour(chart, 0), 0)}/>`,
      );
      parts.push(
        `<text x="${num(x + binBand / 2)}" y="${plot.y + plot.h + 14}" font-size="9" text-anchor="middle" fill="#333">${esc(formatChartNumber(bin.from, chart.numberFormat))}</text>`,
      );
      parts.push(labelText(chart, x + binBand / 2, y - 4, bin.count, '', bins.length));
    });
    return parts.join('');
  }

  if (type === 'box-whisker') {
    const boxBand = plot.w / Math.max(1, seriesList.length);
    seriesList.forEach((series, seriesIndex) => {
      const stats = boxStats(cats.map((c) => series.values[c] ?? 0));
      const cx = plot.x + boxBand * (seriesIndex + 0.5);
      const half = Math.min(40, boxBand * 0.3);
      const colour = seriesColour(chart, chart.series.indexOf(series));
      parts.push(
        `<line x1="${num(cx)}" y1="${num(scaleY(stats.min))}" x2="${num(cx)}" y2="${num(scaleY(stats.max))}" stroke="${colour}"/>`,
        `<rect x="${num(cx - half)}" y="${num(scaleY(stats.q3))}" width="${num(half * 2)}" height="${num(Math.max(1, scaleY(stats.q1) - scaleY(stats.q3)))}" ${fillFor(chart, colour, seriesIndex)}/>`,
        `<line x1="${num(cx - half)}" y1="${num(scaleY(stats.median))}" x2="${num(cx + half)}" y2="${num(scaleY(stats.median))}" stroke="#333" stroke-width="1.5"/>`,
        `<text x="${num(cx)}" y="${plot.y + plot.h + 14}" font-size="10" text-anchor="middle" fill="#333">${esc(series.name)}</text>`,
      );
    });
    return parts.join('');
  }

  if (type === 'waterfall') {
    const series = seriesList[0];
    let running = 0;
    cats.forEach((catIndex, position) => {
      const value = series?.values[catIndex] ?? 0;
      const from = running;
      running += value;
      const y1 = scaleY(Math.max(from, running));
      const y2 = scaleY(Math.min(from, running));
      const width = band * 0.6;
      const colour = value >= 0 ? seriesColour(chart, 0) : '#c00000';
      parts.push(
        `<rect x="${num(centre(position) - width / 2)}" y="${num(y1)}" width="${num(width)}" height="${num(Math.max(1, y2 - y1))}" ${fillFor(chart, colour, 0)}/>`,
      );
      if (position > 0) {
        parts.push(
          `<line x1="${num(centre(position - 1) + width / 2)}" y1="${num(scaleY(from))}" x2="${num(centre(position) - width / 2)}" y2="${num(scaleY(from))}" stroke="#999" stroke-dasharray="3 3"/>`,
        );
      }
      parts.push(
        labelText(chart, centre(position), y1 - 4, value, chart.categories[catIndex], running),
      );
    });
    return parts.join('');
  }

  if (type === 'stock' && seriesList.length >= 4) {
    const [open, high, low, close] = seriesList;
    cats.forEach((catIndex, position) => {
      const cx = centre(position);
      const up = (close.values[catIndex] ?? 0) >= (open.values[catIndex] ?? 0);
      const colour = up ? '#548235' : '#c00000';
      const width = Math.min(24, band * 0.5);
      parts.push(
        `<line x1="${num(cx)}" y1="${num(scaleY(high.values[catIndex] ?? 0))}" x2="${num(cx)}" y2="${num(scaleY(low.values[catIndex] ?? 0))}" stroke="${colour}"/>`,
        `<rect x="${num(cx - width / 2)}" y="${num(scaleY(Math.max(open.values[catIndex] ?? 0, close.values[catIndex] ?? 0)))}" width="${num(width)}" height="${num(Math.max(1, Math.abs(scaleY(open.values[catIndex] ?? 0) - scaleY(close.values[catIndex] ?? 0))))}" fill="${colour}"/>`,
      );
    });
    return parts.join('');
  }

  const isBarFamily = type.startsWith('column') || type.startsWith('bar') || type === 'combo';
  if (isBarFamily) {
    const columnSeries =
      type === 'combo' ? seriesList.filter((series) => series.kind === 'column') : seriesList;
    const gapFactor = 100 / (100 + chart.gapWidthPercent);
    cats.forEach((catIndex, position) => {
      let stackBase = 0;
      columnSeries.forEach((series, seriesPosition) => {
        const value = valueOf(series, catIndex, position);
        const colour = seriesColour(chart, chart.series.indexOf(series));
        const overlapShift = stacked
          ? 0
          : ((seriesPosition - (columnSeries.length - 1) / 2) *
              (1 - chart.overlapPercent / 100) *
              band *
              gapFactor) /
            Math.max(1, columnSeries.length);
        const thickness = stacked
          ? band * gapFactor * 0.8
          : (band * gapFactor * 0.8) / Math.max(1, columnSeries.length);
        if (horizontal) {
          const from = stacked ? stackBase : 0;
          const x1 = scaleX(Math.min(from, from + value));
          const x2 = scaleX(Math.max(from, from + value));
          const y = centre(position) + overlapShift - thickness / 2;
          parts.push(
            `<rect x="${num(x1)}" y="${num(y)}" width="${num(Math.max(1, x2 - x1))}" height="${num(thickness)}" ${fillFor(chart, colour, seriesPosition)}/>`,
          );
          parts.push(
            labelText(
              chart,
              x2 + 4,
              y + thickness / 2 + 3,
              series.values[catIndex] ?? 0,
              chart.categories[catIndex],
              totals[position],
              'start',
            ),
          );
        } else {
          const from = stacked ? stackBase : 0;
          const y1 = scaleY(Math.max(from, from + value));
          const y2 = scaleY(Math.min(from, from + value));
          const x = centre(position) + overlapShift - thickness / 2;
          parts.push(
            `<rect x="${num(x)}" y="${num(y1)}" width="${num(thickness)}" height="${num(Math.max(1, y2 - y1))}" ${fillFor(chart, colour, seriesPosition)}/>`,
          );
          const err = Math.abs(value) * (chart.errorBarsPercent / 100);
          parts.push(
            errorBar(
              chart,
              x + thickness / 2,
              scaleY(from + value + err),
              scaleY(from + value - err),
              colour,
            ),
          );
          parts.push(
            labelText(
              chart,
              x + thickness / 2,
              y1 - 4,
              series.values[catIndex] ?? 0,
              chart.categories[catIndex],
              totals[position],
            ),
          );
        }
        if (stacked) stackBase += value;
      });
    });
  }

  const lineSeries =
    type === 'combo'
      ? seriesList.filter((series) => series.kind === 'line')
      : type.startsWith('line') ||
          type.startsWith('area') ||
          type === 'scatter' ||
          type === 'bubble'
        ? seriesList
        : [];
  const secondaryValues = lineSeries
    .filter((series) => series.axis === 'secondary')
    .flatMap((series) => cats.map((c) => series.values[c] ?? 0));
  const [secMin, secMax] =
    secondaryValues.length > 0 ? domainFor(chart, secondaryValues, true) : [min, max];
  if (secondaryValues.length > 0) {
    for (const tick of axisTicks(secMin, secMax, null)) {
      const y = plot.y + plot.h - ((tick - secMin) / (secMax - secMin)) * plot.h;
      parts.push(
        `<text x="${plot.x + plot.w + 6}" y="${num(y + 3)}" font-size="10" fill="#555">${esc(formatChartNumber(tick, chart.numberFormat))}</text>`,
      );
    }
  }
  const scaleFor = (series: ChartSeries) =>
    series.axis === 'secondary'
      ? (value: number) => plot.y + plot.h - ((value - secMin) / (secMax - secMin)) * plot.h
      : scaleY;

  lineSeries.forEach((series, seriesPosition) => {
    const colour = seriesColour(chart, chart.series.indexOf(series));
    const scale = scaleFor(series);
    const points = cats.map((catIndex, position) => {
      const rawX = Number(chart.categories[catIndex]);
      const x =
        type === 'scatter' || type === 'bubble'
          ? plot.x +
            ((Number.isFinite(rawX) ? rawX : position) / Math.max(1, cats.length - 1 || 1)) *
              (Number.isFinite(rawX)
                ? plot.w /
                  Math.max(1, Math.max(...cats.map((c) => Number(chart.categories[c]) || 0)))
                : plot.w)
          : centre(position);
      return { x, y: scale(valueOf(series, catIndex, position)), catIndex, position };
    });
    if (type.startsWith('area')) {
      const base = stacked
        ? cats.map((catIndex, position) => {
            const below = seriesList
              .slice(0, seriesPosition)
              .reduce((sum, entry) => sum + valueOf(entry, catIndex, position), 0);
            return { x: centre(position), y: scale(below) };
          })
        : points.map((point) => ({ x: point.x, y: zeroY }));
      const top = stacked
        ? cats.map((catIndex, position) => {
            const upto = seriesList
              .slice(0, seriesPosition + 1)
              .reduce((sum, entry) => sum + valueOf(entry, catIndex, position), 0);
            return { x: centre(position), y: scale(upto) };
          })
        : points;
      const areaPath = `${smoothPath(top, series.smoothing)} ${[...base]
        .reverse()
        .map((point) => `L ${num(point.x)} ${num(point.y)}`)
        .join(' ')} Z`;
      parts.push(
        `<path d="${areaPath}" ${fillFor(chart, colour, seriesPosition)} fill-opacity="0.55"/>`,
      );
    } else if (type === 'scatter' || type === 'bubble') {
      for (const point of points) {
        const radius =
          type === 'bubble'
            ? clamp(Math.sqrt(Math.abs(series.values[point.catIndex] ?? 0)) * 4, 3, 26)
            : 4;
        parts.push(
          `<circle cx="${num(point.x)}" cy="${num(point.y)}" r="${num(radius)}" ${fillFor(chart, colour, seriesPosition)} fill-opacity="0.7"/>`,
        );
        parts.push(
          labelText(
            chart,
            point.x,
            point.y - radius - 3,
            series.values[point.catIndex] ?? 0,
            chart.categories[point.catIndex],
            totals[point.position],
          ),
        );
      }
    } else {
      parts.push(
        `<path d="${smoothPath(points, series.smoothing)}" fill="none" stroke="${colour}" stroke-width="2.5"/>`,
      );
      if (type === 'line-markers' || type === 'combo') {
        for (const point of points) {
          parts.push(
            `<circle cx="${num(point.x)}" cy="${num(point.y)}" r="3.5" fill="${colour}"/>`,
          );
        }
      }
      for (const point of points) {
        const err = Math.abs(series.values[point.catIndex] ?? 0) * (chart.errorBarsPercent / 100);
        parts.push(
          errorBar(
            chart,
            point.x,
            scale((series.values[point.catIndex] ?? 0) + err),
            scale((series.values[point.catIndex] ?? 0) - err),
            colour,
          ),
        );
        parts.push(
          labelText(
            chart,
            point.x,
            point.y - 7,
            series.values[point.catIndex] ?? 0,
            chart.categories[point.catIndex],
            totals[point.position],
          ),
        );
      }
    }
    void zeroX;
  });

  if (chart.trendline !== 'none' && seriesList.length > 0 && !horizontal) {
    const first = seriesList[0];
    const values = cats.map((catIndex) => first.values[catIndex] ?? 0);
    const trend = trendlineValues(chart, values);
    const points = trend.map((value, position) => ({ x: centre(position), y: scaleY(value) }));
    parts.push(
      `<path d="${smoothPath(points, false)}" fill="none" stroke="#333" stroke-width="1.8" stroke-dasharray="6 4"/>`,
    );
  }
  return parts.join('');
}

function pieSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const series = visibleSeries(chart)[0];
  const values = cats.map((catIndex) => Math.max(0, series?.values[catIndex] ?? 0));
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;
  const radius = Math.min(plot.w, plot.h) / 2 - 8;
  const inner = chart.typeId === 'doughnut' ? radius * 0.55 : 0;
  const parts: string[] = [];
  let angle = -Math.PI / 2;
  values.forEach((value, position) => {
    const sweep = (value / total) * Math.PI * 2;
    const mid = angle + sweep / 2;
    const explosion = ((series?.explosion ?? 0) / 100) * 30;
    const ox = Math.cos(mid) * explosion;
    const oy = Math.sin(mid) * explosion;
    const x1 = cx + ox + Math.cos(angle) * radius;
    const y1 = cy + oy + Math.sin(angle) * radius;
    const x2 = cx + ox + Math.cos(angle + sweep) * radius;
    const y2 = cy + oy + Math.sin(angle + sweep) * radius;
    const large = sweep > Math.PI ? 1 : 0;
    const colour = categoryColour(chart, cats[position]);
    if (inner > 0) {
      const ix1 = cx + ox + Math.cos(angle) * inner;
      const iy1 = cy + oy + Math.sin(angle) * inner;
      const ix2 = cx + ox + Math.cos(angle + sweep) * inner;
      const iy2 = cy + oy + Math.sin(angle + sweep) * inner;
      parts.push(
        `<path d="M ${num(x1)} ${num(y1)} A ${num(radius)} ${num(radius)} 0 ${large} 1 ${num(x2)} ${num(y2)} L ${num(ix2)} ${num(iy2)} A ${num(inner)} ${num(inner)} 0 ${large} 0 ${num(ix1)} ${num(iy1)} Z" ${fillFor(chart, colour, position)}/>`,
      );
    } else if (sweep >= Math.PI * 2 - 0.001) {
      parts.push(
        `<circle cx="${num(cx + ox)}" cy="${num(cy + oy)}" r="${num(radius)}" ${fillFor(chart, colour, position)}/>`,
      );
    } else {
      parts.push(
        `<path d="M ${num(cx + ox)} ${num(cy + oy)} L ${num(x1)} ${num(y1)} A ${num(radius)} ${num(radius)} 0 ${large} 1 ${num(x2)} ${num(y2)} Z" ${fillFor(chart, colour, position)}/>`,
      );
    }
    const labelRadius = inner > 0 ? (radius + inner) / 2 : radius * 0.65;
    parts.push(
      labelText(
        chart,
        cx + ox + Math.cos(mid) * labelRadius,
        cy + oy + Math.sin(mid) * labelRadius + 3,
        value,
        chart.categories[cats[position]],
        total,
      ),
    );
    angle += sweep;
  });
  return parts.join('');
}

function radarSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const max = Math.max(
    1,
    ...seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
  );
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;
  const radius = Math.min(plot.w, plot.h) / 2 - 24;
  const point = (position: number, fraction: number) => {
    const angle = -Math.PI / 2 + (position / Math.max(1, cats.length)) * Math.PI * 2;
    return {
      x: cx + Math.cos(angle) * radius * fraction,
      y: cy + Math.sin(angle) * radius * fraction,
    };
  };
  const parts: string[] = [];
  for (const ring of [0.25, 0.5, 0.75, 1]) {
    const ringPoints = cats.map((_, position) => point(position, ring));
    parts.push(
      `<polygon points="${ringPoints.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="none" stroke="#ddd"/>`,
    );
  }
  cats.forEach((catIndex, position) => {
    const outer = point(position, 1.12);
    parts.push(
      `<text x="${num(outer.x)}" y="${num(outer.y + 3)}" font-size="10" text-anchor="middle" fill="#333">${esc(chart.categories[catIndex])}</text>`,
    );
  });
  seriesList.forEach((series, seriesIndex) => {
    const colour = seriesColour(chart, chart.series.indexOf(series));
    const points = cats.map((catIndex, position) =>
      point(position, clamp((series.values[catIndex] ?? 0) / max, 0, 1)),
    );
    parts.push(
      `<polygon points="${points.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="${colour}" fill-opacity="0.25" stroke="${colour}" stroke-width="2"/>`,
    );
    void seriesIndex;
  });
  return parts.join('');
}

function funnelSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const series = visibleSeries(chart)[0];
  const values = cats.map((catIndex) => Math.max(0, series?.values[catIndex] ?? 0));
  const max = Math.max(1, ...values);
  const rowH = plot.h / Math.max(1, cats.length);
  const cx = plot.x + plot.w / 2;
  const parts: string[] = [];
  values.forEach((value, position) => {
    const topWidth = (value / max) * plot.w * 0.8;
    const next = values[position + 1] ?? value * 0.7;
    const bottomWidth = (next / max) * plot.w * 0.8;
    const y = plot.y + position * rowH;
    const colour = categoryColour(chart, cats[position]);
    parts.push(
      `<polygon points="${num(cx - topWidth / 2)},${num(y + 2)} ${num(cx + topWidth / 2)},${num(y + 2)} ${num(cx + bottomWidth / 2)},${num(y + rowH - 2)} ${num(cx - bottomWidth / 2)},${num(y + rowH - 2)}" ${fillFor(chart, colour, position)}/>`,
      `<text x="${num(cx)}" y="${num(y + rowH / 2 + 3)}" font-size="11" text-anchor="middle" fill="#fff">${esc(chart.categories[cats[position]])}</text>`,
    );
    parts.push(
      labelText(
        chart,
        cx + topWidth / 2 + 8,
        y + rowH / 2 + 3,
        value,
        chart.categories[cats[position]],
        values[0] || 1,
        'start',
      ),
    );
  });
  return parts.join('');
}

function treemapSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + Math.max(0, series.values[catIndex] ?? 0), 0),
  );
  const grand = totals.reduce((sum, value) => sum + value, 0) || 1;
  const parts: string[] = [];
  let x = plot.x;
  cats.forEach((catIndex, position) => {
    const width = (totals[position] / grand) * plot.w;
    let y = plot.y;
    seriesList.forEach((series, seriesIndex) => {
      const value = Math.max(0, series.values[catIndex] ?? 0);
      const height = totals[position] === 0 ? 0 : (value / totals[position]) * plot.h;
      if (height > 0) {
        const colour =
          seriesList.length > 1
            ? seriesColour(chart, chart.series.indexOf(series))
            : categoryColour(chart, catIndex);
        parts.push(
          `<rect x="${num(x + 1)}" y="${num(y + 1)}" width="${num(Math.max(0, width - 2))}" height="${num(Math.max(0, height - 2))}" ${fillFor(chart, colour, seriesIndex)}/>`,
        );
        if (width > 44 && height > 18) {
          parts.push(
            `<text x="${num(x + width / 2)}" y="${num(y + height / 2 + 3)}" font-size="10" text-anchor="middle" fill="#fff">${esc(chart.categories[catIndex])}</text>`,
          );
        }
      }
      y += height;
    });
    x += width;
  });
  return parts.join('');
}

function sunburstSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + Math.max(0, series.values[catIndex] ?? 0), 0),
  );
  const grand = totals.reduce((sum, value) => sum + value, 0) || 1;
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;
  const radius = Math.min(plot.w, plot.h) / 2 - 8;
  const ring = (
    start: number,
    sweep: number,
    inner: number,
    outer: number,
    colour: string,
    index: number,
  ) => {
    const x1 = cx + Math.cos(start) * outer;
    const y1 = cy + Math.sin(start) * outer;
    const x2 = cx + Math.cos(start + sweep) * outer;
    const y2 = cy + Math.sin(start + sweep) * outer;
    const ix1 = cx + Math.cos(start) * inner;
    const iy1 = cy + Math.sin(start) * inner;
    const ix2 = cx + Math.cos(start + sweep) * inner;
    const iy2 = cy + Math.sin(start + sweep) * inner;
    const large = sweep > Math.PI ? 1 : 0;
    return `<path d="M ${num(x1)} ${num(y1)} A ${num(outer)} ${num(outer)} 0 ${large} 1 ${num(x2)} ${num(y2)} L ${num(ix2)} ${num(iy2)} A ${num(inner)} ${num(inner)} 0 ${large} 0 ${num(ix1)} ${num(iy1)} Z" ${fillFor(chart, colour, index)}/>`;
  };
  const parts: string[] = [];
  let angle = -Math.PI / 2;
  cats.forEach((catIndex, position) => {
    const sweep = (totals[position] / grand) * Math.PI * 2;
    parts.push(
      ring(angle, sweep, radius * 0.3, radius * 0.62, categoryColour(chart, catIndex), position),
    );
    let innerAngle = angle;
    seriesList.forEach((series, seriesIndex) => {
      const value = Math.max(0, series.values[catIndex] ?? 0);
      const seriesSweep = totals[position] === 0 ? 0 : (value / totals[position]) * sweep;
      if (seriesSweep > 0.001) {
        parts.push(
          ring(
            innerAngle,
            seriesSweep,
            radius * 0.64,
            radius,
            seriesColour(chart, chart.series.indexOf(series)),
            seriesIndex,
          ),
        );
      }
      innerAngle += seriesSweep;
    });
    const mid = angle + sweep / 2;
    parts.push(
      `<text x="${num(cx + Math.cos(mid) * radius * 0.46)}" y="${num(cy + Math.sin(mid) * radius * 0.46 + 3)}" font-size="10" text-anchor="middle" fill="#fff">${esc(chart.categories[catIndex])}</text>`,
    );
    angle += sweep;
  });
  return parts.join('');
}

function surfaceSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const max = Math.max(
    1,
    ...seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
  );
  const cols = Math.max(1, cats.length - 1);
  const rows = Math.max(1, seriesList.length - 1);
  const cellW = (plot.w * 0.72) / cols;
  const cellH = (plot.h * 0.34) / rows;
  const originX = plot.x + plot.w * 0.08;
  const originY = plot.y + plot.h * 0.42;
  const project = (col: number, row: number, value: number) => ({
    x: originX + col * cellW + row * cellW * 0.45,
    y: originY + row * cellH - (value / max) * plot.h * 0.38 + col * cellH * 0.18,
  });
  const parts: string[] = [];
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let col = 0; col < cols; col += 1) {
      const corners = [
        project(col, row, seriesList[row]?.values[cats[col]] ?? 0),
        project(col + 1, row, seriesList[row]?.values[cats[col + 1]] ?? 0),
        project(col + 1, row + 1, seriesList[row + 1]?.values[cats[col + 1]] ?? 0),
        project(col, row + 1, seriesList[row + 1]?.values[cats[col]] ?? 0),
      ];
      const avg =
        ((seriesList[row]?.values[cats[col]] ?? 0) +
          (seriesList[row + 1]?.values[cats[col + 1]] ?? 0)) /
        2;
      const colour = categoryColour(chart, Math.min(7, Math.floor((avg / max) * 8)));
      parts.push(
        `<polygon points="${corners.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="${colour}" fill-opacity="0.85" stroke="#fff" stroke-width="0.7"/>`,
      );
    }
  }
  return parts.join('');
}

function mapSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + (series.values[catIndex] ?? 0), 0),
  );
  const min = Math.min(...totals, 0);
  const max = Math.max(...totals, 1);
  const columns = Math.ceil(Math.sqrt(cats.length * (plot.w / Math.max(1, plot.h))));
  const rows = Math.ceil(cats.length / Math.max(1, columns));
  const cellW = plot.w / Math.max(1, columns);
  const cellH = plot.h / Math.max(1, rows);
  const colours = schemeColours(chart.colourSchemeId);
  const parts: string[] = [];
  cats.forEach((catIndex, position) => {
    const col = position % columns;
    const row = Math.floor(position / columns);
    const fraction = max === min ? 0.5 : (totals[position] - min) / (max - min);
    const colour = colours[Math.min(colours.length - 1, Math.floor(fraction * colours.length))];
    const x = plot.x + col * cellW;
    const y = plot.y + row * cellH;
    parts.push(
      `<rect x="${num(x + 2)}" y="${num(y + 2)}" width="${num(cellW - 4)}" height="${num(cellH - 4)}" rx="6" fill="${colour}" fill-opacity="${num(0.35 + fraction * 0.65)}"/>`,
      `<text x="${num(x + cellW / 2)}" y="${num(y + cellH / 2)}" font-size="11" text-anchor="middle" fill="#fff">${esc(chart.categories[catIndex])}</text>`,
    );
    parts.push(
      labelText(
        chart,
        x + cellW / 2,
        y + cellH / 2 + 14,
        totals[position],
        chart.categories[catIndex],
        max,
      ),
    );
  });
  return parts.join('');
}

function legendEntries(chart: DocumentChart): { label: string; colour: string }[] {
  if (['pie', 'doughnut', 'funnel', 'treemap', 'sunburst', 'map'].includes(chart.typeId)) {
    return visibleCategories(chart).map((catIndex) => ({
      label: chart.categories[catIndex],
      colour: categoryColour(chart, catIndex),
    }));
  }
  return visibleSeries(chart).map((series) => ({
    label: series.name,
    colour: seriesColour(chart, chart.series.indexOf(series)),
  }));
}

function legendSvg(chart: DocumentChart, plot: Plot): string {
  if (chart.legend === 'none') return '';
  const entries = legendEntries(chart);
  const parts: string[] = [];
  entries.forEach((entry, index) => {
    let x = plot.x;
    let y = plot.y;
    if (chart.legend === 'bottom') {
      x = plot.x + index * 130;
      y = H - 18;
    } else if (chart.legend === 'top') {
      x = plot.x + index * 130;
      y = 34;
    } else if (chart.legend === 'right') {
      x = W - 118;
      y = plot.y + index * 20;
    } else {
      x = 8;
      y = plot.y + index * 20;
    }
    parts.push(
      `<rect x="${num(x)}" y="${num(y - 9)}" width="11" height="11" fill="${entry.colour}"/>`,
      `<text x="${num(x + 15)}" y="${num(y)}" font-size="11" fill="#333">${esc(entry.label)}</text>`,
    );
  });
  return parts.join('');
}

function dataTableSvg(chart: DocumentChart, plot: Plot): string {
  if (!chart.dataTable) return '';
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const top = plot.y + plot.h + 34;
  const colW = plot.w / Math.max(1, cats.length + 1);
  const parts: string[] = [
    `<line x1="${plot.x}" y1="${top - 12}" x2="${plot.x + plot.w}" y2="${top - 12}" stroke="#bbb"/>`,
  ];
  cats.forEach((catIndex, position) => {
    parts.push(
      `<text x="${num(plot.x + colW * (position + 1.5))}" y="${top}" font-size="10" text-anchor="middle" fill="#333">${esc(chart.categories[catIndex])}</text>`,
    );
  });
  seriesList.forEach((series, seriesIndex) => {
    const y = top + 16 + seriesIndex * 15;
    parts.push(
      `<rect x="${plot.x}" y="${y - 9}" width="10" height="10" fill="${seriesColour(chart, chart.series.indexOf(series))}"/>`,
      `<text x="${plot.x + 14}" y="${y}" font-size="10" fill="#333">${esc(series.name)}</text>`,
    );
    cats.forEach((catIndex, position) => {
      parts.push(
        `<text x="${num(plot.x + colW * (position + 1.5))}" y="${y}" font-size="10" text-anchor="middle" fill="#333">${esc(formatChartNumber(series.values[catIndex] ?? 0, chart.numberFormat))}</text>`,
      );
    });
  });
  return parts.join('');
}

export function chartSvg(rawChart: DocumentChart): string {
  const chart = normalizeChart(rawChart);
  const tableHeight = chart.dataTable ? 52 + visibleSeries(chart).length * 15 : 0;
  const plot: Plot = {
    x: chart.legend === 'left' ? 128 : 56,
    y: chart.title ? (chart.legend === 'top' ? 52 : 40) : chart.legend === 'top' ? 30 : 16,
    w: W - (chart.legend === 'left' ? 128 : 56) - (chart.legend === 'right' ? 128 : 24),
    h:
      H -
      (chart.title ? 56 : 32) -
      tableHeight -
      (chart.legend === 'bottom' ? 26 : 8) -
      (chart.axisTitleX ? 16 : 0),
  };
  const defs = schemeColours(chart.colourSchemeId)
    .map(
      (colour, index) =>
        `<linearGradient id="chart-grad-${index}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}"/><stop offset="1" stop-color="${colour}" stop-opacity="0.55"/></linearGradient>`,
    )
    .join('');
  let body: string;
  if (chart.typeId === 'pie' || chart.typeId === 'doughnut') body = pieSvg(chart, plot);
  else if (chart.typeId === 'radar') body = radarSvg(chart, plot);
  else if (chart.typeId === 'funnel') body = funnelSvg(chart, plot);
  else if (chart.typeId === 'treemap') body = treemapSvg(chart, plot);
  else if (chart.typeId === 'sunburst') body = sunburstSvg(chart, plot);
  else if (chart.typeId === 'surface') body = surfaceSvg(chart, plot);
  else if (chart.typeId === 'map') body = mapSvg(chart, plot);
  else body = cartesianSvg(chart, plot);
  const title = chart.title
    ? `<text x="${W / 2}" y="22" font-size="15" font-weight="600" text-anchor="middle" fill="#222">${esc(chart.title)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(chart.altText || chart.title || 'Chart')}"><defs>${defs}</defs><rect width="${W}" height="${H}" fill="#ffffff"/>${title}${body}${dataTableSvg(chart, plot)}${legendSvg(chart, plot)}</svg>`;
}
