/**
 * Insert > Tables engine (slice 13, .agents/notes/requirements/sheet-tables.md):
 * bound Excel Table objects over SheetWorkbook — create with/without
 * headers, rename/resize/convert, style options, total-row
 * aggregates, calculated columns, remove duplicates, and structured
 * reference expansion for the calc engine. Pure; procedures run it
 * server-side.
 */

/** Split into declaration parts under ./sheet-tables/ so no single file is a god-file. */
export { convertTableToRange } from './sheet-tables/convert-table-to-range';
export { createTable } from './sheet-tables/create-table';
export { expandStructuredReferences } from './sheet-tables/expand-structured-references';
export { listTables } from './sheet-tables/list-tables';
export type {
  TableInfo,
  TableTotalFunction,
} from './sheet-tables/part-01';
export { removeTableDuplicates } from './sheet-tables/remove-table-duplicates';
export { renameTable } from './sheet-tables/rename-table';
export { resizeTable } from './sheet-tables/resize-table';
export { setCalculatedColumn } from './sheet-tables/set-calculated-column';
export { setTableOptions } from './sheet-tables/set-table-options';
export { setTableTotal } from './sheet-tables/set-table-total';
