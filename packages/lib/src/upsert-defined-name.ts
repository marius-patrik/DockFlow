import { isValidDefinedName, type SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { DefinedName } from '@dockflow/lib/sheet/sheet-rule-edits';

/** Add or replace a defined name (same name + scope replaces, Excel-style). */
export function upsertDefinedName(
  workbook: SheetWorkbook,
  entry: DefinedName,
): SheetWorkbook | null {
  if (!isValidDefinedName(entry.name) || !entry.refersTo.trim()) return null;
  const rest = workbook.definedNames.filter(
    (n) =>
      !(
        n.name.toLowerCase() === entry.name.toLowerCase() &&
        (n.scopeSheetId ?? '') === (entry.scopeSheetId ?? '')
      ),
  );
  return { ...workbook, definedNames: [...rest, entry] };
}
