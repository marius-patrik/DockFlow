import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetChartSeries, SheetWorkbook } from '../sheet-model';
import { chartInfo } from './chart-info';
import { clone } from './clone';
import { findChart } from './find-chart';
import { parseRange } from './parse-range';
import type { ChartInfo } from './part-01';

export function setChartSeries(
  workbook: SheetWorkbook,
  input: { chartId: string; index: number; patch: PartialUndefined<SheetChartSeries> },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  const series = chart.series[input.index];
  if (!series) throw new Error(`Series index out of range: ${input.index}`);
  if (input.patch.valuesRef) parseRange(input.patch.valuesRef, 'values');
  if (input.patch.nameRef) parseRange(input.patch.nameRef, 'series name');
  if (input.patch.categoriesRef) parseRange(input.patch.categoriesRef, 'categories');
  Object.assign(series, omitUndefined(input.patch));
  return { workbook: next, chart: chartInfo(sheet, chart) };
}
