import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetChart, SheetChartType } from '../sheet-model';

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

export interface ChartInfo {
  id: string;
  name: string;
  sheetName: string;
  type: SheetChartType;
  title?: string | undefined;
  seriesCount: number;
  dataRange?: string | undefined;
}

export type ChartPatch = PartialUndefined<
  Omit<SheetChart, 'id' | 'series' | 'dataRange' | 'categoriesRef'>
> & { categoriesRef?: string | undefined };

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
