import { adjustRange } from '@dockflow/lib/sheet/adjust-range';
import { adjustSpan } from '@dockflow/lib/sheet/adjust-span';
import { rewriteFormulaForEdit } from '@dockflow/lib/sheet/rewrite-formula-for-edit';
import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';
import type { SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import type { AxisEdit } from '@dockflow/lib/sheet/sheet-reference-rewrite';

/** Rewrite every reference to the edited sheet across the workbook. */
export function rewriteWorkbookReferences(
  workbook: SheetWorkbook,
  editedSheet: SheetWorksheet,
  edit: AxisEdit,
): void {
  for (const sheet of Object.values(workbook.sheets)) {
    for (const cols of Object.values(sheet.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = rewriteFormulaForEdit(cell.f, sheet.name, editedSheet.name, edit);
      }
    }
  }
  for (const defined of workbook.definedNames) {
    const scope = defined.scopeSheetId ? workbook.sheets[defined.scopeSheetId]?.name : undefined;
    defined.refersTo = rewriteFormulaForEdit(defined.refersTo, scope ?? '', editedSheet.name, edit);
  }
  // Ranges living on the edited sheet itself.
  editedSheet.mergeData = editedSheet.mergeData
    .map((merge) => adjustRange(merge, edit))
    .filter((merge): merge is SheetRange => merge !== null);
  editedSheet.conditionalFormats = editedSheet.conditionalFormats
    .map((rule) => {
      const range = adjustRange(rule.range, edit);
      if (!range) return null;
      return {
        ...rule,
        range,
        formulae: rule.formulae.map((f) =>
          rewriteFormulaForEdit(f, editedSheet.name, editedSheet.name, edit),
        ),
      };
    })
    .filter((rule): rule is NonNullable<typeof rule> => rule !== null);
  editedSheet.dataValidations = editedSheet.dataValidations
    .map((rule) => {
      const range = adjustRange(rule.range, edit);
      if (!range) return null;
      return {
        ...rule,
        range,
        formulae: rule.formulae.map((f) =>
          rewriteFormulaForEdit(f, editedSheet.name, editedSheet.name, edit),
        ),
      };
    })
    .filter((rule): rule is NonNullable<typeof rule> => rule !== null);
  // Bound Table objects (slice 13) move/expand/shrink with the edit;
  // column edits keep columns[] in sync with the new width.
  editedSheet.tables = (editedSheet.tables ?? [])
    .map((table) => {
      const range = adjustRange(table.range, edit);
      if (!range) return null;
      const width = range.endColumn - range.startColumn + 1;
      const columns = table.columns.slice(0, width);
      while (columns.length < width) columns.push({ name: `Column${columns.length + 1}` });
      return { ...table, range, columns };
    })
    .filter((table): table is NonNullable<typeof table> => table !== null);
  if (editedSheet.autoFilter) {
    const range = adjustRange(editedSheet.autoFilter.range, edit);
    if (!range) delete editedSheet.autoFilter;
    else {
      editedSheet.autoFilter = {
        range,
        criteria: editedSheet.autoFilter.criteria
          .map((criterion) => {
            if (edit.axis !== 'column') return criterion;
            const span = adjustSpan(
              criterion.column,
              criterion.column,
              range.startRow,
              range.endRow,
              edit,
            );
            return span ? { ...criterion, column: span[0] } : null;
          })
          .filter((criterion): criterion is NonNullable<typeof criterion> => criterion !== null),
      };
    }
  }
  if (editedSheet.freeze && edit.bandStart === undefined) {
    const freeze = editedSheet.freeze;
    if (edit.axis === 'row' && freeze.ySplit > edit.at) {
      freeze.ySplit =
        edit.kind === 'insert'
          ? freeze.ySplit + edit.count
          : Math.max(0, freeze.ySplit - edit.count);
      freeze.startRow = freeze.ySplit;
    }
    if (edit.axis === 'column' && freeze.xSplit > edit.at) {
      freeze.xSplit =
        edit.kind === 'insert'
          ? freeze.xSplit + edit.count
          : Math.max(0, freeze.xSplit - edit.count);
      freeze.startColumn = freeze.xSplit;
    }
  }
}
