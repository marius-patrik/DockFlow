/**
 * View > Workbook Views / Show / Zoom / Window (slice 23,
 * .agents/notes/requirements/sheet-view.md). Pure workbook transforms; procedures in
 * sheet-view-procedures.ts auto-project as MCP tools.
 */
export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
