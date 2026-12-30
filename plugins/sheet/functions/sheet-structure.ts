/**
 * Home Cells structural operations engine (.agents/notes/requirements/sheet-structure.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * Structural edits rewrite references with Excel semantics.
 */

export const MAX_ROWS = 1_048_576;

export const MAX_COLUMNS = 16_384;

/* ------------------------------------------------------------------ */

export type SheetClearMode = 'all' | 'formats' | 'contents';
