import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clampZoom } from './clamp-zoom';
import { parseViewRange } from './parse-view-range';
import { setZoom } from './set-zoom';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';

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
