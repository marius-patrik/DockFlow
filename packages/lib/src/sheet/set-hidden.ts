import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-structure-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-structure-require-range';

export function setHidden(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    axis: 'rows' | 'columns';
    hidden: boolean;
  },
): { workbook: SheetWorkbook; changed: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let changed = 0;
  if (options.axis === 'rows') {
    for (let row = range.startRow; row <= range.endRow; row++) {
      sheet.rowData[String(row)] = { ...sheet.rowData[String(row)], hd: options.hidden ? 1 : 0 };
      changed += 1;
    }
  } else {
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      sheet.columnData[String(column)] = {
        ...sheet.columnData[String(column)],
        hd: options.hidden ? 1 : 0,
      };
      changed += 1;
    }
  }
  return { workbook: next, changed };
}

/* ------------------------------------------------------------------ */
/* Sheet operations                                                    */
