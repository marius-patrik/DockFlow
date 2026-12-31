/**
 * Home Cells structural operations engine (.agents/requirements/sheet-structure.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * Structural edits rewrite references with Excel semantics.
 */

export const MAX_ROWS = 1_048_576;

export const MAX_COLUMNS = 16_384;

/* ------------------------------------------------------------------ */

export type SheetClearMode = 'all' | 'formats' | 'contents';

export { clearRange } from '@dockflow/lib/sheet/clear-range';
export { copySheet } from '@dockflow/lib/sheet/copy-sheet';
export { deleteCells } from '@dockflow/lib/sheet/delete-cells';
export { deleteColumns } from '@dockflow/lib/sheet/delete-columns';
export { deleteRows } from '@dockflow/lib/sheet/delete-rows';
export { deleteSheet } from '@dockflow/lib/sheet/delete-sheet';
export { insertCells } from '@dockflow/lib/sheet/insert-cells';
export { insertColumns } from '@dockflow/lib/sheet/insert-columns';
export { insertRows } from '@dockflow/lib/sheet/insert-rows';
export { insertSheet } from '@dockflow/lib/sheet/insert-sheet';
export { moveSheet } from '@dockflow/lib/sheet/move-sheet';
export { renameSheet } from '@dockflow/lib/sheet/rename-sheet';
export { setColumnWidth } from '@dockflow/lib/sheet/set-column-width';
export { setHidden } from '@dockflow/lib/sheet/set-hidden';
export { setRowHeight } from '@dockflow/lib/sheet/set-row-height';
export { setSheetHidden } from '@dockflow/lib/sheet/set-sheet-hidden';
export { setSheetTabColor } from '@dockflow/lib/sheet/set-sheet-tab-color';
