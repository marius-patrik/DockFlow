import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { displayText } from '@dockflow/lib/sheet/sheet-structure-display-text';
import { pickSheet } from '@dockflow/lib/sheet/sheet-structure-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-structure-require-range';

/** Column width in Excel units; omit width for AutoFit. Stored as px. */
export function setColumnWidth(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; width?: number | undefined },
): { workbook: SheetWorkbook; columns: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let columns = 0;
  for (let column = range.startColumn; column <= range.endColumn; column++) {
    let units = options.width;
    if (units === undefined) {
      let longest = 0;
      for (const cols of Object.values(sheet.cellData)) {
        for (const line of displayText(cols[String(column)]).split('\n')) {
          longest = Math.max(longest, line.length);
        }
      }
      units = Math.min(255, Math.max(2, longest + 2));
    }
    const clamped = Math.min(255, Math.max(0, units));
    sheet.columnData[String(column)] = {
      ...sheet.columnData[String(column)],
      w: Math.round(clamped * 7),
    };
    columns += 1;
  }
  return { workbook: next, columns };
}
