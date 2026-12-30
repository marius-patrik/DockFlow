/**
 * Insert > Tables engine (slice 13, .agents/notes/requirements/sheet-tables.md):
 * bound Excel Table objects over SheetWorkbook — create with/without
 * headers, rename/resize/convert, style options, total-row
 * aggregates, calculated columns, remove duplicates, and structured
 * reference expansion for the calc engine. Pure; procedures run it
 * server-side.
 */

export type {
  TableInfo,
  TableTotalFunction,
} from './sheet-tables/part-01';
/** Split into declaration parts under ./sheet-tables/ so no single file is a god-file. */
export {
  convertTableToRange,
  createTable,
  listTables,
  removeTableDuplicates,
  renameTable,
  resizeTable,
  setCalculatedColumn,
  setTableOptions,
  setTableTotal,
} from './sheet-tables/part-01';
export { expandStructuredReferences } from './sheet-tables/part-02';
