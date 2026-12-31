import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetViewOrThrow } from './sheet-view-sheet-view-or-throw';

export function keepSheetView(workbook: SheetWorkbook, input: { id: string }) {
  const view = sheetViewOrThrow(workbook, input.id);
  view.temporary = false;
  return { workbook, sheetView: view };
}
