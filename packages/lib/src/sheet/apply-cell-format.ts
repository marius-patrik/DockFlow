import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';
import type { SheetFormatPatch } from '@dockflow/lib/sheet/sheet-format';
import { cloneWorkbook } from '@dockflow/lib/sheet/sheet-format-clone-workbook';
import { findSheet } from '@dockflow/lib/sheet/sheet-format-find-sheet';
import { patchStyle } from '@dockflow/lib/sheet/sheet-format-patch-style';
import { resolveStyle } from '@dockflow/lib/sheet/sheet-format-resolve-style';
import type { SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';

/**
 * Clamp whole-row/column ranges to the used extent (min 1 cell).
 * Ordinary finite ranges keep their full extent so formatting empty
 * cells works; only huge ranges (whole row/column) clamp.
 */
function clampRange(sheet: SheetWorksheet, range: SheetRange): SheetRange {
  const area = (range.endRow - range.startRow + 1) * (range.endColumn - range.startColumn + 1);
  if (area <= 100_000) return range;
  let maxRow = 0;
  let maxColumn = 0;
  for (const [rowKey, row] of Object.entries(sheet.cellData)) {
    maxRow = Math.max(maxRow, Number(rowKey));
    for (const columnKey of Object.keys(row)) maxColumn = Math.max(maxColumn, Number(columnKey));
  }
  return {
    startRow: range.startRow,
    startColumn: range.startColumn,
    endRow: Math.min(range.endRow, Math.max(maxRow, range.startRow)),
    endColumn: Math.min(range.endColumn, Math.max(maxColumn, range.startColumn)),
  };
}

export function applyCellFormat(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; format: SheetFormatPatch },
): { workbook: SheetWorkbook; formatted: number } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  const range = clampRange(sheet, parsed);
  let formatted = 0;
  for (let row = range.startRow; row <= range.endRow; row++) {
    const rowKey = String(row);
    sheet.cellData[rowKey] ??= {};
    const rowData = sheet.cellData[rowKey] as Record<string, { s?: unknown }>;
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      const columnKey = String(column);
      rowData[columnKey] ??= {};
      const cell = rowData[columnKey] as {
        s?: string | Record<string, unknown>;
        v?: unknown;
        f?: string;
        t?: number;
      };
      const style = patchStyle(resolveStyle(next, cell), options.format, row, column, range);
      if (Object.keys(style).length) cell.s = style;
      else delete cell.s;
      if (cell.v === undefined && !cell.f && !cell.s) delete rowData[columnKey];
      formatted++;
    }
    if (!Object.keys(rowData).length) delete sheet.cellData[rowKey];
  }
  return { workbook: next, formatted };
}
