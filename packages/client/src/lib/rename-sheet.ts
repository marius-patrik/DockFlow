import { renameSheetReferences } from './rename-sheet-references';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetNameError } from './sheet-name-error';
import { clone } from './sheet-structure-clone';
import { requireSheet } from './sheet-structure-require-sheet';

export function renameSheet(
  workbook: SheetWorkbook,
  options: { sheetName: string; newName: string },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  const error = sheetNameError(next, options.newName, sheet.id);
  if (error) throw new Error(error);
  const oldName = sheet.name;
  const newName = options.newName.trim();
  sheet.name = newName;
  for (const other of Object.values(next.sheets)) {
    for (const cols of Object.values(other.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = renameSheetReferences(cell.f, oldName, newName);
      }
    }
  }
  for (const defined of next.definedNames) {
    defined.refersTo = renameSheetReferences(defined.refersTo, oldName, newName);
  }
  return { workbook: next, sheetName: newName };
}
