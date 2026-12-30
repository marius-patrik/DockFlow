import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetOrThrow } from './sheet-review-sheet-or-throw';

export function setChartAltText(
  workbook: SheetWorkbook,
  input: { sheetId: string; chartId: string; altText: string },
) {
  const sheet = sheetOrThrow(workbook, input.sheetId);
  const chart = sheet.charts.find((c) => c.id === input.chartId);
  if (!chart) throw new Error(`Unknown chart ${input.chartId}`);
  chart.altText = input.altText.trim() || undefined;
  return { workbook };
}
