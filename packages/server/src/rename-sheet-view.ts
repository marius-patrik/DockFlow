import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetViewOrThrow } from './sheet-view-sheet-view-or-throw';

export function renameSheetView(workbook: SheetWorkbook, input: { id: string; name: string }) {
  const view = sheetViewOrThrow(workbook, input.id);
  const name = input.name.trim();
  if (!name) throw new Error('Sheet view needs a name');
  if (
    workbook.sheetViews.some((v) => v.id !== view.id && v.name.toLowerCase() === name.toLowerCase())
  )
    throw new Error(`Sheet view ${name} already exists`);
  view.name = name;
  return { workbook, sheetView: view };
}
