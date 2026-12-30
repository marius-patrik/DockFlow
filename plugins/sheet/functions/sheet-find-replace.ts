import type { SheetCell, SheetWorkbook, SheetWorksheet } from './sheet-model';

/**
 * Find & Replace, Go To and Go To Special engine
 * (.agents/requirements/sheet-find-replace.md). Pure over the workbook model; the
 * server procedures run it, the panel renders results.
 */

export interface SheetFindOptions {
  query: string;
  matchCase?: boolean | undefined;
  entireCell?: boolean | undefined;
  lookIn?: 'values' | 'formulas' | undefined;
  sheetName?: string | undefined;
  searchBy?: 'rows' | 'columns' | undefined;
  limit?: number | undefined;
}

export interface SheetFindHit {
  sheet: string;
  ref: string;
  row: number;
  column: number;
  text: string;
  formula: boolean;
}

export interface LocatedCell {
  sheet: SheetWorksheet;
  row: number;
  column: number;
  cell: SheetCell;
}

export interface SheetReplaceResult {
  workbook: SheetWorkbook;
  replaced: number;
}

export interface SheetGoToTarget {
  sheet: string;
  range: { startRow: number; startColumn: number; endRow: number; endColumn: number };
  ref: string;
}

export const REF_RE = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})(?::\$?([A-Za-z]{1,3})\$?(\d{1,7}))?$/;

export type SheetGoToSpecialKind =
  | 'constants'
  | 'formulas'
  | 'blanks'
  | 'lastCell'
  | 'currentRegion'
  | 'rowDifferences'
  | 'columnDifferences'
  | 'precedents'
  | 'dependents'
  | 'conditionalFormats'
  | 'dataValidation';

export type SheetCellTypeFilter = 'number' | 'text' | 'logical' | 'error';

export const ERROR_VALUES = new Set([
  '#DIV/0!',
  '#N/A',
  '#NAME?',
  '#NULL!',
  '#NUM!',
  '#REF!',
  '#VALUE!',
  '#GETTING_DATA',
]);

export interface SheetGoToSpecialResult {
  sheet: string;
  refs: string[];
  range?: SheetGoToTarget['range'] | undefined;
}

export { findInWorkbook } from './find-in-workbook';
export { goToSpecial } from './go-to-special';
export { replaceInWorkbook } from './replace-in-workbook';
export { resolveGoTo } from './resolve-go-to';
