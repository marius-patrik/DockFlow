import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';

export function setViewToggles(
  workbook: SheetWorkbook,
  input: {
    sheetId?: string | undefined;
    showRuler?: boolean | undefined;
    showFormulaBar?: boolean | undefined;
    showNavigationPane?: boolean | undefined;
    showGridLines?: boolean | undefined;
    showHeadings?: boolean | undefined;
    fullScreen?: boolean | undefined;
    focusCell?: boolean | undefined;
    focusCellColor?: string | undefined;
  },
) {
  const view = workbook.view;
  if (input.showRuler !== undefined) view.showRuler = input.showRuler;
  if (input.showFormulaBar !== undefined) view.showFormulaBar = input.showFormulaBar;
  if (input.showNavigationPane !== undefined) view.showNavigationPane = input.showNavigationPane;
  if (input.fullScreen !== undefined) view.fullScreen = input.fullScreen;
  if (input.focusCell !== undefined) view.focusCell = input.focusCell;
  if (input.focusCellColor !== undefined) view.focusCellColor = input.focusCellColor;
  if (input.showGridLines !== undefined || input.showHeadings !== undefined) {
    const sheet = sheetOrThrow(workbook, activeSheetId(workbook, input.sheetId) ?? '');
    if (input.showGridLines !== undefined) sheet.pageSetup.showGridLines = input.showGridLines;
    if (input.showHeadings !== undefined) sheet.pageSetup.showHeadings = input.showHeadings;
  }
  return { workbook, view };
}
