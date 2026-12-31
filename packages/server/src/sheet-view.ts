/**
 * View > Workbook Views / Show / Zoom / Window (slice 23,
 * .agents/requirements/sheet-view.md). Pure workbook transforms; procedures in
 * sheet-view-procedures.ts auto-project as MCP tools.
 */
const _uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const _clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const _clampZoom = (zoom: number) =>
  Number.isFinite(zoom) ? Math.min(400, Math.max(10, Math.round(zoom))) : 100;

/** Excel grid bounds: columns A..XFD, rows 1..1048576. */
export const MAX_SHEET_COLUMN = 16383;

export const MAX_SHEET_ROW = 1048575;
