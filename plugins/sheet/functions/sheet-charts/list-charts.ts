import type { SheetWorkbook } from '../sheet-model';
import { chartInfo } from './chart-info';
import type { ChartInfo } from './part-01';

export function listCharts(workbook: SheetWorkbook): { charts: ChartInfo[] } {
  const charts: ChartInfo[] = [];
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (sheet) for (const chart of sheet.charts ?? []) charts.push(chartInfo(sheet, chart));
  }
  return { charts };
}
