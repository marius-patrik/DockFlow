import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Exit the active sheet view; temporary views drop unless kept. */
export function exitSheetView(workbook: SheetWorkbook, input: { keep?: boolean | undefined } = {}) {
  const id = workbook.view.activeSheetViewId;
  workbook.view.activeSheetViewId = undefined;
  if (!id) return { workbook, exited: null };
  const view = workbook.sheetViews.find((v) => v.id === id);
  if (view?.temporary && !input.keep)
    workbook.sheetViews = workbook.sheetViews.filter((v) => v.id !== id);
  else if (view && input.keep) view.temporary = false;
  return { workbook, exited: view ?? null };
}
