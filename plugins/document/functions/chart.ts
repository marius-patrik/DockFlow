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

export const MAX_CATEGORIES = 24;

export const MAX_SERIES = 8;

export const SAMPLE_CATEGORIES = ['Q1', 'Q2', 'Q3', 'Q4'];

export const SAMPLE_SERIES: { name: string; values: number[] }[] = [
  { name: 'Series 1', values: [4.3, 2.5, 3.5, 4.5] },
  { name: 'Series 2', values: [2.4, 4.4, 1.8, 2.8] },
  { name: 'Series 3', values: [2, 2, 3, 5] },
];

export interface BoxStats {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}
export { addChartCategory } from './add-chart-category';
export { addChartSeries } from './add-chart-series';
export { applyChartQuickLayout } from './apply-chart-quick-layout';
export { categoryColour } from './category-colour';
export { changeChartType } from './change-chart-type';
export { chartBoxStyle } from './chart-box-style';
export { chartSchemeColours } from './chart-scheme-colours';
export { chartToText } from './chart-to-text';
export { defaultChart } from './default-chart';
export { formatChartNumber } from './format-chart-number';
export { normalizeChart } from './normalize-chart';
export { parseChartDataText } from './parse-chart-data-text';
export { removeChartCategory } from './remove-chart-category';
export { removeChartSeries } from './remove-chart-series';
export { seriesColour } from './series-colour';
export { setChartCell } from './set-chart-cell';
export { visibleCategories } from './visible-categories';
export { visibleSeries } from './visible-series';
