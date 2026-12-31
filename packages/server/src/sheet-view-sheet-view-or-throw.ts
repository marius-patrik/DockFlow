import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export const sheetViewOrThrow = (workbook: SheetWorkbook, id: string) => {
  const view = workbook.sheetViews.find((v) => v.id === id);
  if (!view) throw new Error(`Unknown sheet view ${id}`);
  return view;
};
