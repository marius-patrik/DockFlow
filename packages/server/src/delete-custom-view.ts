import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function deleteCustomView(workbook: SheetWorkbook, input: { id: string }) {
  if (!workbook.customViews.some((v) => v.id === input.id))
    throw new Error(`Unknown custom view ${input.id}`);
  workbook.customViews = workbook.customViews.filter((v) => v.id !== input.id);
  if (workbook.view.activeCustomViewId === input.id) workbook.view.activeCustomViewId = undefined;
  return { workbook };
}
