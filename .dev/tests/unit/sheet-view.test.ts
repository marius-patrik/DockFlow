import { describe, expect, test } from 'bun:test';
import { blankWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { addCustomView } from '../../../packages/server/src/add-custom-view';
import { applySheetView } from '../../../packages/server/src/apply-sheet-view';
import { arrangeWindows } from '../../../packages/server/src/arrange-windows';
import { createSheetView } from '../../../packages/server/src/create-sheet-view';
import { exitSheetView } from '../../../packages/server/src/exit-sheet-view';
import { exportWorkspace } from '../../../packages/server/src/export-workspace';
import { freezePanes } from '../../../packages/server/src/freeze-panes';
import { importWorkspace } from '../../../packages/server/src/import-workspace';
import { newWindow } from '../../../packages/server/src/new-window';
import { pageBreakPreview } from '../../../packages/server/src/page-break-preview';
import { parseViewRange } from '../../../packages/server/src/parse-view-range';
import { renameSheetView } from '../../../packages/server/src/rename-sheet-view';
import { selectionSummary } from '../../../packages/server/src/selection-summary';
import { setSideBySide } from '../../../packages/server/src/set-side-by-side';
import { setViewMode } from '../../../packages/server/src/set-view-mode';
import { setViewToggles } from '../../../packages/server/src/set-view-toggles';
import { setZoom } from '../../../packages/server/src/set-zoom';
import { showCustomView } from '../../../packages/server/src/show-custom-view';
import { splitWindow } from '../../../packages/server/src/split-window';
import { zoomToSelection } from '../../../packages/server/src/zoom-to-selection';

describe('sheet view (slice 23)', () => {
  test('zoom clamps and zoom-to-selection fits the range', () => {
    const wb = blankWorkbook('View');
    expect(setZoom(wb, { zoom: 999 }).zoom).toBe(400);
    expect(setZoom(wb, { zoom: 1 }).zoom).toBe(10);
    // A1:B2 at default 80px cols / 20px rows = 160x40; viewport 800x400.
    expect(
      zoomToSelection(wb, { selection: 'A1:B2', viewportWidth: 800, viewportHeight: 400 }).zoom,
    ).toBe(400);
    expect(
      zoomToSelection(wb, { selection: 'A1:J10', viewportWidth: 800, viewportHeight: 200 }).zoom,
    ).toBe(100);
  });

  test('freeze variants and split panes', () => {
    const wb = blankWorkbook('View');
    expect(freezePanes(wb, { kind: 'topRow' }).freeze).toEqual({
      xSplit: 0,
      ySplit: 1,
      startRow: 1,
      startColumn: 0,
    });
    expect(freezePanes(wb, { kind: 'custom', ref: 'C3' }).freeze).toEqual({
      xSplit: 2,
      ySplit: 2,
      startRow: 2,
      startColumn: 2,
    });
    expect(() => freezePanes(wb, { kind: 'custom', ref: 'A1' })).toThrow();
    expect(freezePanes(wb, { kind: 'none' }).freeze).toBeNull();
    expect(splitWindow(wb, { ref: 'B2' }).split).toEqual({
      xSplit: 1,
      ySplit: 1,
      topLeftRef: 'B2',
    });
  });

  test('show toggles sync gridlines/headings into page setup', () => {
    const wb = blankWorkbook('View');
    setViewToggles(wb, { showGridLines: false, showHeadings: false, focusCell: true });
    expect(wb.sheets['sheet-1']!.pageSetup.showGridLines).toBe(false);
    expect(wb.sheets['sheet-1']!.pageSetup.showHeadings).toBe(false);
    expect(wb.view.focusCell).toBe(true);
  });

  test('custom view captures and restores hidden rows, filter, print settings', () => {
    const wb = blankWorkbook('View');
    const sheet = wb.sheets['sheet-1']!;
    sheet.rowData['2'] = { hd: 1 };
    sheet.autoFilter = {
      range: { startRow: 0, startColumn: 0, endRow: 9, endColumn: 2 },
      criteria: [],
    };
    sheet.pageSetup.orientation = 'landscape';
    const { customView } = addCustomView(wb, {
      name: 'Print',
      includePrintSettings: true,
      includeHiddenRowsColsFilters: true,
    });
    sheet.rowData['2'] = {};
    sheet.autoFilter = undefined;
    sheet.pageSetup.orientation = 'portrait';
    showCustomView(wb, { id: customView.id });
    expect(sheet.rowData['2']!.hd).toBe(1);
    expect(wb.sheets['sheet-1']!.autoFilter?.range.endRow).toBe(9);
    expect(wb.sheets['sheet-1']!.pageSetup.orientation).toBe('landscape');
    expect(() => addCustomView(wb, { name: 'print' })).toThrow();
  });

  test('sheet view temporary drops on exit, kept view survives', () => {
    const wb = blankWorkbook('View');
    const temp = createSheetView(wb, { name: 'Temp', temporary: true }).sheetView;
    applySheetView(wb, { id: temp.id });
    exitSheetView(wb, {});
    expect(wb.sheetViews).toHaveLength(0);
    const kept = createSheetView(wb, { name: 'Mine', temporary: true }).sheetView;
    applySheetView(wb, { id: kept.id });
    exitSheetView(wb, { keep: true });
    expect(wb.sheetViews[0]!.temporary).toBe(false);
  });

  test('windows arrange, side-by-side and workspace round-trip', () => {
    const wb = blankWorkbook('View');
    newWindow(wb, {});
    arrangeWindows(wb, { layout: 'vertical' });
    expect(wb.windows.map((w) => [w.x, w.width])).toEqual([
      [0, 50],
      [50, 50],
    ]);
    setSideBySide(wb, { enabled: true });
    expect(wb.windows.every((w) => w.sideBySide && w.synchronousScrolling)).toBe(true);
    const { workspace } = exportWorkspace(wb);
    const other = blankWorkbook('Other');
    importWorkspace(other, { workspace });
    expect(other.windows).toHaveLength(2);
    expect(other.view.activeWindowId).toBe(wb.view.activeWindowId);
  });

  test('page break preview pages in both orders', () => {
    const wb = blankWorkbook('View');
    const sheet = wb.sheets['sheet-1']!;
    sheet.cellData = { '9': { '3': { v: 1 } } };
    sheet.outline.rowBreaks = [5];
    sheet.pageSetup.columnBreaks = [2];
    const down = pageBreakPreview(wb, {});
    expect(down.pages.map((p) => p.range)).toEqual(['A1:B5', 'C1:D5', 'A6:B10', 'C6:D10']);
    sheet.pageSetup.pageOrder = 'overThenDown';
    expect(pageBreakPreview(wb, {}).pages.map((p) => p.range)).toEqual([
      'A1:B5',
      'A6:B10',
      'C1:D5',
      'C6:D10',
    ]);
  });

  test('selection summary counts numbers for the status bar', () => {
    const wb = blankWorkbook('View');
    wb.sheets['sheet-1']!.cellData = {
      '0': { '0': { v: 10 }, '1': { v: 20 }, '2': { v: 'x' } },
    };
    const summary = selectionSummary(wb, { selection: 'A1:C1' });
    expect(summary.count).toBe(3);
    expect(summary.sum).toBe(30);
    expect(summary.average).toBe(15);
  });

  test('references outside the Excel grid are rejected', () => {
    expect(() => parseViewRange('A0')).toThrow();
    expect(() => parseViewRange('XFE1')).toThrow();
    expect(() => parseViewRange('A1048577')).toThrow();
    expect(parseViewRange('XFD1048576')).toEqual({
      startRow: 1048575,
      startColumn: 16383,
      endRow: 1048575,
      endColumn: 16383,
    });
    const wb = blankWorkbook('View');
    expect(() => setViewMode(wb, { mode: 'normal', selection: 'A0' })).toThrow();
  });

  test('full-grid selection summary and zoom stay fast and correct', () => {
    const wb = blankWorkbook('View');
    wb.sheets['sheet-1']!.cellData = { '0': { '0': { v: 5 } }, '999': { '9': { v: 7 } } };
    const summary = selectionSummary(wb, { selection: 'A1:XFD1048576' });
    expect(summary).toMatchObject({ count: 2, numbers: 2, sum: 12, min: 5, max: 7 });
    // Hidden columns/rows contribute no size to zoom-to-selection.
    wb.sheets['sheet-1']!.columnData = { '1': { hd: 1 } };
    wb.sheets['sheet-1']!.rowData = { '1': { hd: 1 } };
    expect(
      zoomToSelection(wb, { selection: 'A1:B2', viewportWidth: 80, viewportHeight: 20 }).zoom,
    ).toBe(100);
  });

  test('zoom/mode sync only the window showing that sheet', () => {
    const wb = blankWorkbook('View');
    wb.sheets['sheet-2'] = { ...wb.sheets['sheet-1']!, id: 'sheet-2', name: 'Sheet2' };
    wb.sheetOrder.push('sheet-2');
    newWindow(wb, { sheetId: 'sheet-1' });
    setZoom(wb, { sheetId: 'sheet-2', zoom: 200 });
    expect(wb.windows.at(-1)?.zoom).toBe(100);
    setZoom(wb, { sheetId: 'sheet-1', zoom: 150 });
    expect(wb.windows.at(-1)?.zoom).toBe(150);
  });

  test('duplicate breaks, cascade bounds, rename and title uniqueness', () => {
    const wb = blankWorkbook('View');
    const sheet = wb.sheets['sheet-1']!;
    sheet.cellData = { '9': { '3': { v: 1 } } };
    sheet.outline.rowBreaks = [5, 5];
    sheet.pageSetup.columnBreaks = [2, 2];
    expect(pageBreakPreview(wb, {}).pages.map((p) => p.range)).toEqual([
      'A1:B5',
      'C1:D5',
      'A6:B10',
      'C6:D10',
    ]);
    for (let i = 0; i < 10; i++) newWindow(wb, {});
    arrangeWindows(wb, { layout: 'cascade' });
    expect(wb.windows.every((w) => w.x + w.width <= 100 && w.y + w.height <= 100)).toBe(true);
    expect(new Set(wb.windows.map((w) => w.title)).size).toBe(wb.windows.length);
    const a = createSheetView(wb, { name: ' Alpha ' }).sheetView;
    createSheetView(wb, { name: 'Beta' });
    expect(a.name).toBe('Alpha');
    expect(() => renameSheetView(wb, { id: a.id, name: 'beta' })).toThrow();
    expect(renameSheetView(wb, { id: a.id, name: 'Alpha' }).sheetView.name).toBe('Alpha');
  });

  test('workspace import clamps zoom, clears dangling ids, rejects unknown sheets', () => {
    const wb = blankWorkbook('View');
    const { workspace } = exportWorkspace(wb);
    workspace.view.zooms['sheet-1'] = 9999;
    workspace.view.activeCustomViewId = 'gone';
    workspace.view.activeWindowId = 'gone';
    importWorkspace(wb, { workspace });
    expect(wb.view.zooms['sheet-1']).toBe(400);
    expect(wb.view.activeCustomViewId).toBeUndefined();
    expect(wb.view.activeWindowId).toBe(wb.windows.find((w) => !w.hidden)?.id);
    const bad = exportWorkspace(wb).workspace;
    bad.windows[0]!.sheetId = 'nope';
    expect(() => importWorkspace(wb, { workspace: bad })).toThrow();
  });
});
