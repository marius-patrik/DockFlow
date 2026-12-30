import type { SheetWorkbook } from '../sheet-model';
import { chartInfo } from './chart-info';
import { clone } from './clone';
import { deriveSeries } from './derive-series';
import { findChart } from './find-chart';
import type { ChartInfo } from './part-01';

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
