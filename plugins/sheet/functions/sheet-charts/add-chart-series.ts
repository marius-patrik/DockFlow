import type { SheetWorkbook } from '../sheet-model';
import { chartInfo } from './chart-info';
import { clone } from './clone';
import { findChart } from './find-chart';
import { parseRange } from './parse-range';
import type { ChartInfo } from './part-01';

export function addChartSeries(
  workbook: SheetWorkbook,
  input: {
    chartId: string;
    valuesRef: string;
    name?: string | undefined;
    nameRef?: string | undefined;
    categoriesRef?: string | undefined;
    color?: string | undefined;
  },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  parseRange(input.valuesRef, 'values');
  if (input.nameRef) parseRange(input.nameRef, 'series name');
  if (input.categoriesRef) parseRange(input.categoriesRef, 'categories');
  if (chart.series.length >= 255) throw new Error('A chart can hold at most 255 series');
  chart.series.push({
    name: input.name ?? (input.nameRef ? undefined : `Series ${chart.series.length + 1}`),
    nameRef: input.nameRef,
    valuesRef: input.valuesRef,
    categoriesRef: input.categoriesRef,
    color: input.color,
    hidden: false,
  });
  return { workbook: next, chart: chartInfo(sheet, chart) };
}
