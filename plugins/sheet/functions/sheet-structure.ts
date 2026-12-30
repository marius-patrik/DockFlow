/**
 * Home Cells structural operations engine (.agents/requirements/sheet-structure.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * Structural edits rewrite references with Excel semantics.
 */

export const MAX_ROWS = 1_048_576;

export const MAX_COLUMNS = 16_384;

/* ------------------------------------------------------------------ */

export type SheetClearMode = 'all' | 'formats' | 'contents';

export { clearRange } from './clear-range';
export { copySheet } from './copy-sheet';
export { deleteCells } from './delete-cells';
export { deleteColumns } from './delete-columns';
export { deleteRows } from './delete-rows';
export { deleteSheet } from './delete-sheet';
export { insertCells } from './insert-cells';
export { insertColumns } from './insert-columns';
export { insertRows } from './insert-rows';
export { insertSheet } from './insert-sheet';
export { moveSheet } from './move-sheet';
export { renameSheet } from './rename-sheet';
export { setColumnWidth } from './set-column-width';
export { setHidden } from './set-hidden';
export { setRowHeight } from './set-row-height';
export { setSheetHidden } from './set-sheet-hidden';
export { setSheetTabColor } from './set-sheet-tab-color';
