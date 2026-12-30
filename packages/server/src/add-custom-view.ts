import type { SheetCustomView, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { clone } from './sheet-view-clone';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';
import { uid } from './sheet-view-uid';

const hiddenIndexes = (data: Record<string, { hd?: number | undefined }>) =>
  Object.entries(data)
    .filter(([, v]) => v.hd)
    .map(([k]) => Number(k))
    .sort((a, b) => a - b);

export function addCustomView(
  workbook: SheetWorkbook,
  input: {
    name: string;
    sheetId?: string | undefined;
    includePrintSettings?: boolean | undefined;
    includeHiddenRowsColsFilters?: boolean | undefined;
  },
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  const sheet = sheetOrThrow(workbook, sheetId);
  const name = input.name.trim();
  if (!name) throw new Error('Custom view needs a name');
  if (workbook.customViews.some((v) => v.name.toLowerCase() === name.toLowerCase()))
    throw new Error(`Custom view ${name} already exists`);
  const includeHidden = input.includeHiddenRowsColsFilters ?? false;
  const view: SheetCustomView = {
    id: uid('custom-view'),
    name,
    sheetId,
    mode: workbook.view.mode,
    zoom: workbook.view.zooms[sheetId] ?? 100,
    selection: workbook.view.selection,
    showGridLines: sheet.pageSetup.showGridLines,
    showHeadings: sheet.pageSetup.showHeadings,
    showFormulaBar: workbook.view.showFormulaBar,
    includePrintSettings: input.includePrintSettings ?? false,
    includeHiddenRowsColsFilters: includeHidden,
    pageSetup: input.includePrintSettings ? clone(sheet.pageSetup) : undefined,
    hiddenRows: includeHidden ? hiddenIndexes(sheet.rowData) : [],
    hiddenColumns: includeHidden ? hiddenIndexes(sheet.columnData) : [],
    autoFilter: includeHidden && sheet.autoFilter ? clone(sheet.autoFilter) : undefined,
  };
  workbook.customViews.push(view);
  return { workbook, customView: view };
}
