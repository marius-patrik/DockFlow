import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';
import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { cloneWorkbook } from './sheet-format-clone-workbook';
import { findSheet } from './sheet-format-find-sheet';
import { patchStyle } from './sheet-format-patch-style';
import { resolveStyle } from './sheet-format-resolve-style';

/**
 * Apply a format patch to an explicit cell list with per-cell border
 * semantics (named cell styles: each cell gets the style's edges).
 * Clones the workbook once.
 */
export function applyCellFormatToCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; cells: [number, number][]; format: SheetFormatPatch },
): { workbook: SheetWorkbook; formatted: number } {
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  let formatted = 0;
  for (const [row, column] of options.cells) {
    const rowKey = String(row);
    const columnKey = String(column);
    sheet.cellData[rowKey] ??= {};
    const rowData = sheet.cellData[rowKey] as Record<string, { s?: unknown }>;
    rowData[columnKey] ??= {};
    const cell = rowData[columnKey] as {
      s?: string | Record<string, unknown>;
      v?: unknown;
      f?: string;
      t?: number;
    };
    const single: SheetRange = {
      startRow: row,
      startColumn: column,
      endRow: row,
      endColumn: column,
    };
    const style = patchStyle(resolveStyle(next, cell), options.format, row, column, single);
    if (Object.keys(style).length) cell.s = style;
    else delete cell.s;
    if (cell.v === undefined && !cell.f && !cell.s) delete rowData[columnKey];
    formatted++;
  }
  for (const rowKey of Object.keys(sheet.cellData)) {
    if (!Object.keys(sheet.cellData[rowKey] as object).length) delete sheet.cellData[rowKey];
  }
  return { workbook: next, formatted };
}
