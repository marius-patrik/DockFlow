/**
 * Insert > Charts engine (slice 18, docs/plans/sheet-charts.md).
 * Pure over SheetWorkbook; procedures run it server-side and the
 * panel renders the computed data as SVG. Chart data computation
 * (values, totals, axis scale, trendlines, error bars) lives here,
 * never in the client.
 */

/** Split into declaration parts under ./sheet-charts/ so no single file is a god-file. */
export {
  CHART_TYPES,
  chartFamily,
  isStacked,
  isPercentStacked,
  deriveSeries,
  listCharts,
  createChart,
  recommendedCharts,
  updateChart,
  deleteChart,
  switchChartRowColumn,
  addChartSeries,
  setChartSeries,
  removeChartSeries,
  niceAxis,
} from './sheet-charts/part-01';
export type { ChartInfo, ChartPatch, ChartSeriesData, ChartData } from './sheet-charts/part-01';
export { chartData } from './sheet-charts/part-02';
