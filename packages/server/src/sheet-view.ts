import {
  columnIndex,
  columnLetters,
  type SheetCustomView,
  type SheetSheetView,
  type SheetViewMode,
  type SheetWorkbook,
  type SheetWorkbookWindow,
  type SheetWorkspace,
} from '@dockflow/plugin-sheet/functions/sheet-model';

/**
 * View > Workbook Views / Show / Zoom / Window (slice 23,
 * .agents/notes/requirements/sheet-view.md). Pure workbook transforms; procedures in
 * sheet-view-procedures.ts auto-project as MCP tools.
 */
const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
export const clampZoom = (zoom: number) =>
  Number.isFinite(zoom) ? Math.min(400, Math.max(10, Math.round(zoom))) : 100;

/** Excel grid bounds: columns A..XFD, rows 1..1048576. */
export const MAX_SHEET_COLUMN = 16383;
export const MAX_SHEET_ROW = 1048575;

/** Sync the active window only when it shows the sheet being changed. */
function syncActiveWindow(
  workbook: SheetWorkbook,
  sheetId: string,
  patch: { mode?: SheetViewMode; zoom?: number },
) {
  const win = workbook.windows.find((w) => w.id === workbook.view.activeWindowId);
  if (win && win.sheetId === sheetId) Object.assign(win, patch);
}

function sheetOrThrow(workbook: SheetWorkbook, sheetId: string) {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) throw new Error(`Unknown sheet ${sheetId}`);
  return sheet;
}
const activeSheetId = (workbook: SheetWorkbook, sheetId?: string | undefined) =>
  sheetId ?? workbook.view.activeSheetId ?? workbook.sheetOrder[0];

/** Parse A1 or A1:B2 into a 0-based range. */
export function parseViewRange(ref: string) {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})(?::\$?([A-Za-z]{1,3})\$?(\d{1,7}))?$/.exec(
    ref.trim(),
  );
  if (!match) throw new Error(`Invalid cell reference ${ref}`);
  const startColumn = columnIndex(match[1] ?? '');
  const startRow = Number(match[2]) - 1;
  const endColumn = match[3] ? columnIndex(match[3]) : startColumn;
  const endRow = match[4] ? Number(match[4]) - 1 : startRow;
  if (
    startRow < 0 ||
    endRow < 0 ||
    startRow > MAX_SHEET_ROW ||
    endRow > MAX_SHEET_ROW ||
    startColumn > MAX_SHEET_COLUMN ||
    endColumn > MAX_SHEET_COLUMN
  )
    throw new Error(`Cell reference out of range ${ref}`);
  return {
    startRow: Math.min(startRow, endRow),
    startColumn: Math.min(startColumn, endColumn),
    endRow: Math.max(startRow, endRow),
    endColumn: Math.max(startColumn, endColumn),
  };
}
const refOf = (row: number, column: number) => `${columnLetters(column)}${row + 1}`;

export function setViewMode(
  workbook: SheetWorkbook,
  input: { mode: SheetViewMode; sheetId?: string | undefined; selection?: string | undefined },
) {
  if (input.sheetId) sheetOrThrow(workbook, input.sheetId);
  if (input.selection) parseViewRange(input.selection);
  workbook.view.mode = input.mode;
  if (input.sheetId) workbook.view.activeSheetId = input.sheetId;
  if (input.selection) workbook.view.selection = input.selection.toUpperCase();
  syncActiveWindow(workbook, activeSheetId(workbook, input.sheetId) ?? '', { mode: input.mode });
  return { workbook, view: workbook.view };
}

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

export function setZoom(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined; zoom: number },
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  sheetOrThrow(workbook, sheetId);
  const zoom = clampZoom(input.zoom);
  workbook.view.zooms[sheetId] = zoom;
  syncActiveWindow(workbook, sheetId, { zoom });
  return { workbook, sheetId, zoom };
}

/** Zoom so the selection fills the viewport (column widths/row heights in px). */
export function zoomToSelection(
  workbook: SheetWorkbook,
  input: {
    sheetId?: string | undefined;
    selection: string;
    viewportWidth: number;
    viewportHeight: number;
  },
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  const sheet = sheetOrThrow(workbook, sheetId);
  const range = parseViewRange(input.selection);
  // Default size times span, adjusted only by customised/hidden entries:
  // a full-grid selection must not iterate every row/column.
  let width = (range.endColumn - range.startColumn + 1) * 80;
  for (const [key, col] of Object.entries(sheet.columnData)) {
    const c = Number(key);
    if (c >= range.startColumn && c <= range.endColumn) width += (col.hd ? 0 : (col.w ?? 80)) - 80;
  }
  let height = (range.endRow - range.startRow + 1) * 20;
  for (const [key, row] of Object.entries(sheet.rowData)) {
    const r = Number(key);
    if (r >= range.startRow && r <= range.endRow) height += (row.hd ? 0 : (row.h ?? 20)) - 20;
  }
  const zoom = clampZoom(
    Math.min(input.viewportWidth / Math.max(width, 1), input.viewportHeight / Math.max(height, 1)) *
      100,
  );
  workbook.view.selection = input.selection.toUpperCase();
  return { ...setZoom(workbook, { sheetId, zoom }), range };
}

export function freezePanes(
  workbook: SheetWorkbook,
  input: {
    sheetId?: string | undefined;
    kind: 'topRow' | 'firstColumn' | 'custom' | 'none';
    ref?: string | undefined;
  },
) {
  const sheet = sheetOrThrow(workbook, activeSheetId(workbook, input.sheetId) ?? '');
  if (input.kind === 'none') sheet.freeze = undefined;
  else if (input.kind === 'topRow')
    sheet.freeze = { xSplit: 0, ySplit: 1, startRow: 1, startColumn: 0 };
  else if (input.kind === 'firstColumn')
    sheet.freeze = { xSplit: 1, ySplit: 0, startRow: 0, startColumn: 1 };
  else {
    if (!input.ref) throw new Error('Custom freeze needs a cell reference');
    const { startRow, startColumn } = parseViewRange(input.ref);
    if (startRow === 0 && startColumn === 0)
      throw new Error('Freeze panes needs a cell below/right of A1');
    sheet.freeze = { xSplit: startColumn, ySplit: startRow, startRow, startColumn };
  }
  return { workbook, freeze: sheet.freeze ?? null };
}

export function splitWindow(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined; ref: string },
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  sheetOrThrow(workbook, sheetId);
  const { startRow, startColumn } = parseViewRange(input.ref);
  if (startRow === 0 && startColumn === 0) throw new Error('Split needs a cell below/right of A1');
  const split = {
    xSplit: startColumn,
    ySplit: startRow,
    topLeftRef: refOf(startRow, startColumn),
  };
  workbook.view.splits[sheetId] = split;
  return { workbook, sheetId, split };
}

export function removeSplit(workbook: SheetWorkbook, input: { sheetId?: string | undefined }) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  delete workbook.view.splits[sheetId];
  return { workbook, sheetId };
}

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

export function deleteCustomView(workbook: SheetWorkbook, input: { id: string }) {
  if (!workbook.customViews.some((v) => v.id === input.id))
    throw new Error(`Unknown custom view ${input.id}`);
  workbook.customViews = workbook.customViews.filter((v) => v.id !== input.id);
  if (workbook.view.activeCustomViewId === input.id) workbook.view.activeCustomViewId = undefined;
  return { workbook };
}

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

const sheetViewOrThrow = (workbook: SheetWorkbook, id: string) => {
  const view = workbook.sheetViews.find((v) => v.id === id);
  if (!view) throw new Error(`Unknown sheet view ${id}`);
  return view;
};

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

export function applySheetView(workbook: SheetWorkbook, input: { id: string }) {
  const view = sheetViewOrThrow(workbook, input.id);
  const sheet = sheetOrThrow(workbook, view.sheetId);
  sheet.autoFilter = view.autoFilter ? clone(view.autoFilter) : undefined;
  workbook.view.activeSheetId = view.sheetId;
  workbook.view.selection = view.selection;
  workbook.view.zooms[view.sheetId] = view.zoom;
  syncActiveWindow(workbook, view.sheetId, { zoom: view.zoom });
  workbook.view.activeSheetViewId = view.id;
  return { workbook, sheetView: view };
}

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

export function keepSheetView(workbook: SheetWorkbook, input: { id: string }) {
  const view = sheetViewOrThrow(workbook, input.id);
  view.temporary = false;
  return { workbook, sheetView: view };
}

export function deleteSheetView(workbook: SheetWorkbook, input: { id: string }) {
  sheetViewOrThrow(workbook, input.id);
  workbook.sheetViews = workbook.sheetViews.filter((v) => v.id !== input.id);
  if (workbook.view.activeSheetViewId === input.id) workbook.view.activeSheetViewId = undefined;
  return { workbook };
}

export function newWindow(workbook: SheetWorkbook, input: { sheetId?: string | undefined } = {}) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  sheetOrThrow(workbook, sheetId);
  let suffix = workbook.windows.length + 1;
  while (workbook.windows.some((w) => w.title === `${workbook.name}:${suffix}`)) suffix++;
  const win: SheetWorkbookWindow = {
    id: uid('window'),
    title: `${workbook.name}:${suffix}`,
    sheetId,
    mode: workbook.view.mode,
    zoom: workbook.view.zooms[sheetId] ?? 100,
    hidden: false,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    sideBySide: false,
    synchronousScrolling: false,
  };
  workbook.windows.push(win);
  workbook.view.activeWindowId = win.id;
  return { workbook, window: win };
}

export function arrangeWindows(
  workbook: SheetWorkbook,
  input: { layout: 'tiled' | 'horizontal' | 'vertical' | 'cascade' },
) {
  const visible = workbook.windows.filter((w) => !w.hidden);
  visible.forEach((win, i) => {
    if (input.layout === 'horizontal')
      Object.assign(win, {
        x: 0,
        y: (100 / visible.length) * i,
        width: 100,
        height: 100 / visible.length,
      });
    else if (input.layout === 'vertical')
      Object.assign(win, {
        x: (100 / visible.length) * i,
        y: 0,
        width: 100 / visible.length,
        height: 100,
      });
    else if (input.layout === 'cascade')
      Object.assign(win, { x: (i % 8) * 4, y: (i % 8) * 4, width: 72, height: 72 });
    else {
      const cols = Math.ceil(Math.sqrt(visible.length));
      const rows = Math.ceil(visible.length / cols);
      Object.assign(win, {
        x: (100 / cols) * (i % cols),
        y: (100 / rows) * Math.floor(i / cols),
        width: 100 / cols,
        height: 100 / rows,
      });
    }
  });
  return { workbook, windows: workbook.windows };
}

const windowOrThrow = (workbook: SheetWorkbook, id: string) => {
  const win = workbook.windows.find((w) => w.id === id);
  if (!win) throw new Error(`Unknown window ${id}`);
  return win;
};

export function setWindowHidden(workbook: SheetWorkbook, input: { id: string; hidden: boolean }) {
  const win = windowOrThrow(workbook, input.id);
  if (input.hidden && workbook.windows.filter((w) => !w.hidden).length <= 1)
    throw new Error('Cannot hide the only visible window');
  win.hidden = input.hidden;
  if (input.hidden && workbook.view.activeWindowId === win.id)
    workbook.view.activeWindowId = workbook.windows.find((w) => !w.hidden)?.id;
  return { workbook, window: win };
}

export function switchWindow(workbook: SheetWorkbook, input: { id: string }) {
  const win = windowOrThrow(workbook, input.id);
  win.hidden = false;
  workbook.view.activeWindowId = win.id;
  workbook.view.activeSheetId = win.sheetId;
  workbook.view.mode = win.mode;
  workbook.view.zooms[win.sheetId] = win.zoom;
  return { workbook, window: win };
}

export function setSideBySide(
  workbook: SheetWorkbook,
  input: { enabled: boolean; synchronousScrolling?: boolean | undefined },
) {
  const visible = workbook.windows.filter((w) => !w.hidden);
  for (const win of visible) {
    win.sideBySide = input.enabled;
    win.synchronousScrolling = input.enabled && (input.synchronousScrolling ?? true);
  }
  if (input.enabled) arrangeWindows(workbook, { layout: 'vertical' });
  return { workbook, windows: workbook.windows };
}

export function resetWindowPosition(workbook: SheetWorkbook) {
  for (const win of workbook.windows)
    Object.assign(win, {
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      sideBySide: false,
      synchronousScrolling: false,
    });
  return { workbook, windows: workbook.windows };
}

/** Page Break Preview: pages from print area/used range + manual breaks. */
export function pageBreakPreview(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined } = {},
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  const sheet = sheetOrThrow(workbook, sheetId);
  let bounds = sheet.pageSetup.printArea[0];
  if (!bounds) {
    let endRow = 0;
    let endColumn = 0;
    for (const [row, cells] of Object.entries(sheet.cellData)) {
      endRow = Math.max(endRow, Number(row));
      for (const col of Object.keys(cells)) endColumn = Math.max(endColumn, Number(col));
    }
    bounds = { startRow: 0, startColumn: 0, endRow, endColumn };
  }
  const cuts = (start: number, end: number, breaks: number[]) =>
    [...new Set([start, ...breaks.filter((b) => b > start && b <= end), end + 1])].sort(
      (a, b) => a - b,
    );
  const rowCuts = cuts(bounds.startRow, bounds.endRow, sheet.outline.rowBreaks);
  const colCuts = cuts(bounds.startColumn, bounds.endColumn, sheet.pageSetup.columnBreaks);
  const bands = (cuts: number[]) =>
    cuts.slice(0, -1).map((start, i) => ({ start, end: (cuts[i + 1] ?? 0) - 1 }));
  const rowBands = bands(rowCuts);
  const colBands = bands(colCuts);
  const pages: {
    page: number;
    startRow: number;
    endRow: number;
    startColumn: number;
    endColumn: number;
    range: string;
  }[] = [];
  const push = (r: (typeof rowBands)[number], c: (typeof colBands)[number]) =>
    pages.push({
      page: pages.length + 1,
      startRow: r.start,
      endRow: r.end,
      startColumn: c.start,
      endColumn: c.end,
      range: `${refOf(r.start, c.start)}:${refOf(r.end, c.end)}`,
    });
  if (sheet.pageSetup.pageOrder === 'overThenDown')
    for (const c of colBands) for (const r of rowBands) push(r, c);
  else for (const r of rowBands) for (const c of colBands) push(r, c);
  return {
    sheetId,
    printArea: `${refOf(bounds.startRow, bounds.startColumn)}:${refOf(bounds.endRow, bounds.endColumn)}`,
    pageOrder: sheet.pageSetup.pageOrder,
    pages,
  };
}

export function navigationPane(workbook: SheetWorkbook) {
  return {
    sheets: workbook.sheetOrder.map((id) => ({
      id,
      name: workbook.sheets[id]?.name ?? id,
      hidden: Boolean(workbook.sheets[id]?.hidden),
      tables: (workbook.sheets[id]?.tables ?? []).map((t) => t.name),
      charts: (workbook.sheets[id]?.charts ?? []).map((c) => c.title || c.id),
    })),
    definedNames: workbook.definedNames.map((d) => d.name),
    comments: workbook.comments.length,
    notes: workbook.notes.length,
  };
}

/** Status-bar selection summary: average / count / sum and friends. */
export function selectionSummary(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined; selection: string },
) {
  const sheet = sheetOrThrow(workbook, activeSheetId(workbook, input.sheetId) ?? '');
  const range = parseViewRange(input.selection);
  let count = 0;
  let numbers = 0;
  let sum = 0;
  let min: number | null = null;
  let max: number | null = null;
  // Populated cells only: a full-grid selection must not scan every cell.
  for (const [rowKey, cells] of Object.entries(sheet.cellData)) {
    const r = Number(rowKey);
    if (r < range.startRow || r > range.endRow) continue;
    for (const [colKey, cell] of Object.entries(cells)) {
      const c = Number(colKey);
      if (c < range.startColumn || c > range.endColumn) continue;
      const value = cell?.v;
      if (value === undefined || value === null || value === '') continue;
      count++;
      if (typeof value === 'number') {
        numbers++;
        sum += value;
        min = min === null ? value : Math.min(min, value);
        max = max === null ? value : Math.max(max, value);
      }
    }
  }
  return {
    selection: input.selection.toUpperCase(),
    mode: 'ready' as const,
    count,
    numbers,
    sum,
    average: numbers ? sum / numbers : null,
    min,
    max,
  };
}

export function exportWorkspace(workbook: SheetWorkbook): { workspace: SheetWorkspace } {
  return {
    workspace: clone({
      view: workbook.view,
      customViews: workbook.customViews,
      sheetViews: workbook.sheetViews,
      windows: workbook.windows,
    }),
  };
}

export function importWorkspace(workbook: SheetWorkbook, input: { workspace: SheetWorkspace }) {
  const workspace = clone(input.workspace);
  // Fail closed on references to sheets this workbook does not have,
  // rather than persisting a view state that crashes on first use.
  const referenced = [
    workspace.view.activeSheetId,
    ...workspace.customViews.map((v) => v.sheetId),
    ...workspace.sheetViews.map((v) => v.sheetId),
    ...workspace.windows.map((w) => w.sheetId),
  ].filter((id): id is string => Boolean(id));
  for (const id of referenced) sheetOrThrow(workbook, id);
  for (const sheetId of Object.keys(workspace.view.zooms)) {
    sheetOrThrow(workbook, sheetId);
    workspace.view.zooms[sheetId] = clampZoom(workspace.view.zooms[sheetId] ?? 0);
  }
  for (const view of [...workspace.customViews, ...workspace.sheetViews])
    view.zoom = clampZoom(view.zoom);
  for (const win of workspace.windows) win.zoom = clampZoom(win.zoom);
  if (!workspace.customViews.some((v) => v.id === workspace.view.activeCustomViewId))
    workspace.view.activeCustomViewId = undefined;
  if (!workspace.sheetViews.some((v) => v.id === workspace.view.activeSheetViewId))
    workspace.view.activeSheetViewId = undefined;
  if (!workspace.windows.some((w) => w.id === workspace.view.activeWindowId))
    workspace.view.activeWindowId = workspace.windows.find((w) => !w.hidden)?.id;
  workbook.view = workspace.view;
  workbook.customViews = workspace.customViews;
  workbook.sheetViews = workspace.sheetViews;
  workbook.windows = workspace.windows;
  return { workbook };
}
