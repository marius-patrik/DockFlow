import type { SheetChart, SheetWorkbook, SheetWorksheet } from '../sheet-model';

export function findChart(
  workbook: SheetWorkbook,
  chartId: string,
): { sheet: SheetWorksheet; chart: SheetChart; index: number } {
  for (const sheet of Object.values(workbook.sheets)) {
    const index = (sheet.charts ?? []).findIndex((c) => c.id === chartId || c.name === chartId);
    if (index >= 0) return { sheet, chart: sheet.charts[index] as SheetChart, index };
  }
  throw new Error(`Chart not found: ${chartId}`);
}
