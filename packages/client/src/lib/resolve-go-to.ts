import type { SheetGoToTarget } from '@dockflow/plugin-sheet/functions/sheet-find-replace';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseRef } from './sheet-find-replace-parse-ref';
import { rangeRef } from './sheet-find-replace-range-ref';
import { sheetByName } from './sheet-find-replace-sheet-by-name';

/** Resolve "A1", "A1:B2", "Sheet2!A1", "'My Sheet'!A1:B2" or a defined name. */
export function resolveGoTo(workbook: SheetWorkbook, target: string): SheetGoToTarget | null {
  const text = target.trim();
  if (!text) return null;
  const bang = text.lastIndexOf('!');
  if (bang > 0) {
    let sheetName = text.slice(0, bang);
    if (sheetName.startsWith("'") && sheetName.endsWith("'"))
      sheetName = sheetName.slice(1, -1).replace(/''/g, "'");
    const sheet = sheetByName(workbook, sheetName);
    const range = parseRef(text.slice(bang + 1));
    if (sheet && range) return { sheet: sheet.name, range, ref: rangeRef(range) };
    return null;
  }
  const range = parseRef(text);
  if (range) {
    const first = workbook.sheets[workbook.sheetOrder[0] ?? ''];
    if (first) return { sheet: first.name, range, ref: rangeRef(range) };
  }
  const defined = workbook.definedNames.find((d) => d.name.toLowerCase() === text.toLowerCase());
  if (defined) return resolveGoTo(workbook, defined.refersTo.replace(/^=/, ''));
  return null;
}
