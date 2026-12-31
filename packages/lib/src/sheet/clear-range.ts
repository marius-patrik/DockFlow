import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { SheetClearMode } from '@dockflow/lib/sheet/sheet-structure';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-structure-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-structure-require-range';

export function clearRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; mode: SheetClearMode },
): { workbook: SheetWorkbook; cleared: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let cleared = 0;
  for (let row = range.startRow; row <= range.endRow; row++) {
    const cols = sheet.cellData[String(row)];
    if (!cols) continue;
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      const cell = cols[String(column)];
      if (!cell) continue;
      cleared += 1;
      if (options.mode === 'all') delete cols[String(column)];
      else if (options.mode === 'formats') delete cell.s;
      else {
        delete cell.v;
        delete cell.f;
        delete cell.t;
        if (!cell.s) delete cols[String(column)];
      }
    }
    if (Object.keys(cols).length === 0) delete sheet.cellData[String(row)];
  }
  if (options.mode === 'all') {
    sheet.mergeData = sheet.mergeData.filter(
      (merge) =>
        merge.endRow < range.startRow ||
        merge.startRow > range.endRow ||
        merge.endColumn < range.startColumn ||
        merge.startColumn > range.endColumn,
    );
  }
  return { workbook: next, cleared };
}
