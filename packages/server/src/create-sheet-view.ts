import type { SheetSheetView, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { clone } from './sheet-view-clone';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';
import { uid } from './sheet-view-uid';

export function createSheetView(
  workbook: SheetWorkbook,
  input: {
    name: string;
    sheetId?: string | undefined;
    temporary?: boolean | undefined;
    createdBy?: string | undefined;
  },
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  const sheet = sheetOrThrow(workbook, sheetId);
  const name = input.name.trim();
  if (!name) throw new Error('Sheet view needs a name');
  if (workbook.sheetViews.some((v) => v.name.toLowerCase() === name.toLowerCase()))
    throw new Error(`Sheet view ${name} already exists`);
  const view: SheetSheetView = {
    id: uid('sheet-view'),
    name,
    sheetId,
    temporary: input.temporary ?? false,
    zoom: workbook.view.zooms[sheetId] ?? 100,
    selection: workbook.view.selection,
    autoFilter: sheet.autoFilter ? clone(sheet.autoFilter) : undefined,
    createdBy: input.createdBy,
  };
  workbook.sheetViews.push(view);
  return { workbook, sheetView: view };
}
