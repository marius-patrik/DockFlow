import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import { cloneWorkbook } from '@dockflow/lib/sheet/sheet-format-clone-workbook';
import { findSheet } from '@dockflow/lib/sheet/sheet-format-find-sheet';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';

export function unmergeCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { workbook: SheetWorkbook; unmerged: number } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  const before = sheet.mergeData.length;
  sheet.mergeData = sheet.mergeData.filter(
    (m) =>
      !(
        m.startRow <= parsed.endRow &&
        m.endRow >= parsed.startRow &&
        m.startColumn <= parsed.endColumn &&
        m.endColumn >= parsed.startColumn
      ),
  );
  return { workbook: next, unmerged: before - sheet.mergeData.length };
}
