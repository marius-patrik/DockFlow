import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetByName } from './sheet-audit-sheet-by-name';
import { FormulaError } from './sheet-formula-parser';

export function setShowFormulas(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; show: boolean },
) {
  const sheetId = sheetByName(wb, input.sheetName);
  const sheet = wb.sheets[sheetId];
  if (!sheet) throw new FormulaError('#REF!');
  return {
    workbook: {
      ...wb,
      sheets: { ...wb.sheets, [sheetId]: { ...sheet, showFormulas: input.show } },
    },
  };
}
