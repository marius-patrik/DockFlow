/**
 * Insert > Charts engine (slice 18, docs/plans/sheet-charts.md).
 * Pure over SheetWorkbook; procedures run it server-side and the
 * panel renders the computed data as SVG. Chart data computation
 * (values, totals, axis scale, trendlines, error bars) lives here,
 * never in the client.
 */

export type { ChartData, ChartInfo, ChartPatch, ChartSeriesData } from './sheet-charts/part-01';
/** Split into declaration parts under ./sheet-charts/ so no single file is a god-file. */
export {
  addChartSeries,
  CHART_TYPES,
  chartFamily,
  createChart,
  deleteChart,
  deriveSeries,
  isPercentStacked,
  isStacked,
  listCharts,
  niceAxis,
  recommendedCharts,
  removeChartSeries,
  setChartSeries,
  switchChartRowColumn,
  updateChart,
} from './sheet-charts/part-01';
export { chartData } from './sheet-charts/part-02';
