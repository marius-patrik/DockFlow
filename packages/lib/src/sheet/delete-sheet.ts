import { rewriteFormulaForEdit } from '@dockflow/lib/sheet/rewrite-formula-for-edit';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { AxisEdit } from '@dockflow/lib/sheet/sheet-reference-rewrite';
import { MAX_ROWS } from '@dockflow/lib/sheet/sheet-structure';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { requireSheet } from '@dockflow/lib/sheet/sheet-structure-require-sheet';

export function deleteSheet(
  workbook: SheetWorkbook,
  options: { sheetName: string },
): { workbook: SheetWorkbook; deleted: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  if (next.sheetOrder.length <= 1) throw new Error('A workbook must contain at least one sheet');
  const visible = Object.values(next.sheets).filter((s) => !s.hidden);
  if (visible.length <= 1 && !sheet.hidden) {
    throw new Error('A workbook must contain at least one visible sheet');
  }
  // References to the deleted sheet become #REF!.
  const edit: AxisEdit = { axis: 'row', kind: 'delete', at: 0, count: MAX_ROWS };
  for (const other of Object.values(next.sheets)) {
    if (other.id === sheet.id) continue;
    for (const cols of Object.values(other.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = rewriteFormulaForEdit(cell.f, other.name, sheet.name, edit);
      }
    }
  }
  next.definedNames = next.definedNames
    .filter((defined) => defined.scopeSheetId !== sheet.id)
    .map((defined) => ({
      ...defined,
      refersTo: rewriteFormulaForEdit(defined.refersTo, '', sheet.name, edit),
    }));
  delete next.sheets[sheet.id];
  next.sheetOrder = next.sheetOrder.filter((id) => id !== sheet.id);
  return { workbook: next, deleted: sheet.name };
}
