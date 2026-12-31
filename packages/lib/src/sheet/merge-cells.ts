import { applyCellFormat } from '@dockflow/lib/sheet/apply-cell-format';
import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';
import { cloneWorkbook } from '@dockflow/lib/sheet/sheet-format-clone-workbook';
import { findSheet } from '@dockflow/lib/sheet/sheet-format-find-sheet';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';

export function mergeCells(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    mode?: 'center' | 'across' | 'cells' | undefined;
  },
): { workbook: SheetWorkbook; merged: number } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  if (parsed.startRow === parsed.endRow && parsed.startColumn === parsed.endColumn) {
    throw new Error('Merge needs at least two cells');
  }
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  const mode = options.mode ?? 'cells';
  const overlaps = (m: SheetRange) =>
    m.startRow <= parsed.endRow &&
    m.endRow >= parsed.startRow &&
    m.startColumn <= parsed.endColumn &&
    m.endColumn >= parsed.startColumn;
  sheet.mergeData = sheet.mergeData.filter((m) => !overlaps(m));
  const merges: SheetRange[] =
    mode === 'across'
      ? Array.from({ length: parsed.endRow - parsed.startRow + 1 }, (_, i) => ({
          startRow: parsed.startRow + i,
          endRow: parsed.startRow + i,
          startColumn: parsed.startColumn,
          endColumn: parsed.endColumn,
        }))
      : [parsed];
  // Excel keeps only the top-left value of each merge.
  for (const merge of merges) {
    for (let row = merge.startRow; row <= merge.endRow; row++) {
      for (let column = merge.startColumn; column <= merge.endColumn; column++) {
        if (row === merge.startRow && column === merge.startColumn) continue;
        const cell = sheet.cellData[String(row)]?.[String(column)];
        if (cell) {
          delete cell.v;
          delete cell.f;
          delete cell.t;
        }
      }
    }
    sheet.mergeData.push(merge);
  }
  if (mode === 'center') {
    const formatted = applyCellFormat(next, {
      sheetName: sheet.name,
      range: options.range,
      format: { horizontal: 'center', vertical: 'middle' },
    });
    return { workbook: formatted.workbook, merged: merges.length };
  }
  return { workbook: next, merged: merges.length };
}
