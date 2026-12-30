import type { SheetWorkbook } from '../sheet-model';
import { chartInfo } from './chart-info';
import { clone } from './clone';
import { findChart } from './find-chart';
import type { ChartInfo } from './part-01';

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
