import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clone } from './sheet-view-clone';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';
import { syncActiveWindow } from './sheet-view-sync-active-window';

export function showCustomView(workbook: SheetWorkbook, input: { id: string }) {
  const view = workbook.customViews.find((v) => v.id === input.id);
  if (!view) throw new Error(`Unknown custom view ${input.id}`);
  const sheet = sheetOrThrow(workbook, view.sheetId);
  workbook.view.mode = view.mode;
  workbook.view.activeSheetId = view.sheetId;
  workbook.view.selection = view.selection;
  workbook.view.showFormulaBar = view.showFormulaBar;
  workbook.view.zooms[view.sheetId] = view.zoom;
  workbook.view.activeCustomViewId = view.id;
  sheet.pageSetup.showGridLines = view.showGridLines;
  sheet.pageSetup.showHeadings = view.showHeadings;
  if (view.includePrintSettings && view.pageSetup) sheet.pageSetup = clone(view.pageSetup);
  syncActiveWindow(workbook, view.sheetId, { mode: view.mode, zoom: view.zoom });
  if (view.includeHiddenRowsColsFilters) {
    for (const row of Object.values(sheet.rowData)) row.hd = undefined;
    for (const col of Object.values(sheet.columnData)) col.hd = undefined;
    for (const r of view.hiddenRows)
      sheet.rowData[String(r)] = { ...sheet.rowData[String(r)], hd: 1 };
    for (const c of view.hiddenColumns)
      sheet.columnData[String(c)] = { ...sheet.columnData[String(c)], hd: 1 };
    sheet.autoFilter = view.autoFilter ? clone(view.autoFilter) : undefined;
  }
  return { workbook, customView: view };
}
