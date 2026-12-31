import { formatA1Range } from '@dockflow/lib/format-a1-range';
import { isValidDefinedName, type SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { upsertDefinedName } from '@dockflow/lib/upsert-defined-name';

/**
 * Create names from selection: top-row labels become workbook names for the
 * data below them (Excel "Create Names from Selection", top row option).
 * Labels are sanitised to valid defined names; invalid/duplicate skipped.
 */
export function createNamesFromTopRow(
  workbook: SheetWorkbook,
  sheetId: string,
  range: { startRow: number; startColumn: number; endRow: number; endColumn: number },
): { workbook: SheetWorkbook; created: string[] } {
  const sheet = workbook.sheets[sheetId];
  if (!sheet || range.endRow <= range.startRow) return { workbook, created: [] };
  let next = workbook;
  const created: string[] = [];
  for (let col = range.startColumn; col <= range.endColumn; col++) {
    const label = sheet.cellData[String(range.startRow)]?.[String(col)]?.v;
    if (typeof label !== 'string' || !label.trim()) continue;
    const name = label.trim().replace(/[^A-Za-z0-9_.?]/g, '_');
    if (!isValidDefinedName(name)) continue;
    const refersTo = `'${sheet.name.replace(/'/g, "''")}'!${formatA1Range({
      startRow: range.startRow + 1,
      startColumn: col,
      endRow: range.endRow,
      endColumn: col,
    })}`;
    const updated = upsertDefinedName(next, { name, refersTo });
    if (updated) {
      next = updated;
      created.push(name);
    }
  }
  return { workbook: next, created };
}
