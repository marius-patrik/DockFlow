/**
 * Insert > Charts engine (slice 18, .agents/notes/requirements/sheet-charts.md).
 * Pure over SheetWorkbook; procedures run it server-side and the
 * panel renders the computed data as SVG. Chart data computation
 * (values, totals, axis scale, trendlines, error bars) lives here,
 * never in the client.
 */

/** Split into declaration parts under ./sheet-charts/ so no single file is a god-file. */
export { addChartSeries } from './sheet-charts/add-chart-series';
export { chartData } from './sheet-charts/chart-data';
export { chartFamily } from './sheet-charts/chart-family';
export { createChart } from './sheet-charts/create-chart';
export { deleteChart } from './sheet-charts/delete-chart';
export { isPercentStacked } from './sheet-charts/is-percent-stacked';
export { isStacked } from './sheet-charts/is-stacked';
export { listCharts } from './sheet-charts/list-charts';
export { niceAxis } from './sheet-charts/nice-axis';
export type {
  ChartData,
  ChartInfo,
} from './sheet-charts/part-01';
export { CHART_TYPES } from './sheet-charts/part-01';
export { recommendedCharts } from './sheet-charts/recommended-charts';
export { removeChartSeries } from './sheet-charts/remove-chart-series';
export { setChartSeries } from './sheet-charts/set-chart-series';
export { switchChartRowColumn } from './sheet-charts/switch-chart-row-column';
export { updateChart } from './sheet-charts/update-chart';
