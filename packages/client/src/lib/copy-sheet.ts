import { renameSheetReferences } from './rename-sheet-references';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetNameError } from './sheet-name-error';
import { clone } from './sheet-structure-clone';
import { newSheetId } from './sheet-structure-new-sheet-id';
import { requireSheet } from './sheet-structure-require-sheet';
import { uniqueSheetName } from './sheet-structure-unique-sheet-name';

export function copySheet(
  workbook: SheetWorkbook,
  options: { sheetName: string; newName?: string | undefined },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const source = requireSheet(next, options.sheetName);
  if (next.sheetOrder.length >= 256) throw new Error('Workbook sheet limit reached');
  const name = options.newName
    ? (() => {
        const error = sheetNameError(next, options.newName as string);
        if (error) throw new Error(error);
        return (options.newName as string).trim();
      })()
    : uniqueSheetName(next, source.name);
  const id = newSheetId(next);
  const copy = structuredClone(source);
  copy.id = id;
  copy.name = name;
  // Self-references in the copy point at the copy, as in Excel.
  if (name !== source.name) {
    for (const cols of Object.values(copy.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = renameSheetReferences(cell.f, source.name, name);
      }
    }
  }
  next.sheets[id] = copy;
  next.sheetOrder.splice(next.sheetOrder.indexOf(source.id) + 1, 0, id);
  // Scoped defined names follow the copy.
  for (const defined of [...next.definedNames]) {
    if (defined.scopeSheetId === source.id) {
      next.definedNames.push({ ...defined, scopeSheetId: id });
    }
  }
  return { workbook: next, sheetName: name };
}
