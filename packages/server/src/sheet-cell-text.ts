import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/**
 * Sheet-cell projection (database.md §3): flatten a workbook's cells to
 * `SheetName!A1: value` lines (formula appended when present) so cell
 * contents are promoted into `search_chunks` and stay queryable through
 * search/MCP instead of only inside the workbook JSONB. Bounded: at
 * most MAX_CELLS non-empty cells, in sheet order then row/column order.
 */

const MAX_CELLS = 20_000;

export function sheetCellText(workbook: SheetWorkbook): string {
  const lines: string[] = [];
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (!sheet) continue;
    const rows = Object.keys(sheet.cellData)
      .map(Number)
      .filter((row) => Number.isSafeInteger(row) && row >= 0)
      .sort((a, b) => a - b);
    for (const row of rows) {
      const cells = sheet.cellData[String(row)] ?? {};
      const columns = Object.keys(cells)
        .map(Number)
        .filter((column) => Number.isSafeInteger(column) && column >= 0)
        .sort((a, b) => a - b);
      for (const column of columns) {
        if (lines.length >= MAX_CELLS) return lines.join('\n');
        const cell = cells[String(column)];
        if (!cell) continue;
        const value = cell.v === null || cell.v === undefined ? '' : String(cell.v);
        if (!value && !cell.f) continue;
        const address = `${sheet.name}!${columnLetters(column)}${row + 1}`;
        lines.push(cell.f ? `${address}: ${value} (${cell.f})` : `${address}: ${value}`);
      }
    }
  }
  return lines.join('\n');
}
