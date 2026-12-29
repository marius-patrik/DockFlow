/**
 * Server-side .xlsx <-> SheetWorkbook conversion via ExcelJS
 * (.agents/notes/plans/sheet-app.md). Values, formulas, merges, dimensions, freeze
 * panes and basic font/fill/alignment/number-format styles round-trip.
 */

export { workbookToXlsx } from './sheet-xlsx/workbook-to-xlsx';
export { xlsxToWorkbook } from './sheet-xlsx/xlsx-to-workbook';
