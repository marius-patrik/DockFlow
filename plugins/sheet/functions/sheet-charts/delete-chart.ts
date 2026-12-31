import type { SheetWorkbook } from '../sheet-model';
import { clone } from './clone';
import { findChart } from './find-chart';

export function deleteChart(
  workbook: SheetWorkbook,
  input: { chartId: string },
): { workbook: SheetWorkbook; deleted: string } {
  const next = clone(workbook);
  const { sheet, chart, index } = findChart(next, input.chartId);
  sheet.charts.splice(index, 1);
  return { workbook: next, deleted: chart.name };
}
