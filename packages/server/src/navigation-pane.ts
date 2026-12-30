import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function navigationPane(workbook: SheetWorkbook) {
  return {
    sheets: workbook.sheetOrder.map((id) => ({
      id,
      name: workbook.sheets[id]?.name ?? id,
      hidden: Boolean(workbook.sheets[id]?.hidden),
      tables: (workbook.sheets[id]?.tables ?? []).map((t) => t.name),
      charts: (workbook.sheets[id]?.charts ?? []).map((c) => c.title || c.id),
    })),
    definedNames: workbook.definedNames.map((d) => d.name),
    comments: workbook.comments.length,
    notes: workbook.notes.length,
  };
}
