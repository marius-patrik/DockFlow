import {
  CHART_COLOUR_SCHEMES,
  CHART_STYLES,
  CHART_TYPES,
  type ChartDataLabels,
  type ChartLegend,
  type ChartNumberFormat,
  type ChartSeries,
  type ChartStyle,
  type ChartTrendline,
  type DocumentChart,
  MAX_CATEGORIES,
  MAX_SERIES,
  SAMPLE_CATEGORIES,
  SAMPLE_SERIES,
} from './chart';
import { clamp } from './chart-clamp';
import { finiteNumber } from './chart-finite-number';

function text(value: unknown, fallback: string, cap = 120): string {
  return typeof value === 'string' && value.trim() ? value.slice(0, cap) : fallback;
}

function hexColour(value: unknown): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : '';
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
