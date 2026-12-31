import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { displayText } from '@dockflow/lib/sheet/sheet-structure-display-text';
import { pickSheet } from '@dockflow/lib/sheet/sheet-structure-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-structure-require-range';

/** Row height in points; omit height for AutoFit. Stored as px. */
export function setRowHeight(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; height?: number | undefined },
): { workbook: SheetWorkbook; rows: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let rows = 0;
  for (let row = range.startRow; row <= range.endRow; row++) {
    let points = options.height;
    if (points === undefined) {
      // AutoFit: wrapped line count against current column widths.
      let lines = 1;
      const cols = sheet.cellData[String(row)] ?? {};
      for (const [colKey, cell] of Object.entries(cols)) {
        const text = displayText(cell);
        if (!text) continue;
        const widthPx = sheet.columnData[colKey]?.w ?? 64;
        const charsPerLine = Math.max(1, Math.floor(widthPx / 7));
        const wrapped = text
          .split('\n')
          .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
        lines = Math.max(lines, wrapped);
      }
      points = Math.min(409.5, Math.max(15, lines * 15));
    }
    const clamped = Math.min(409.5, Math.max(0, points));
    sheet.rowData[String(row)] = {
      ...sheet.rowData[String(row)],
      h: Math.round(clamped * 1.333),
    };
    rows += 1;
  }
  return { workbook: next, rows };
}
