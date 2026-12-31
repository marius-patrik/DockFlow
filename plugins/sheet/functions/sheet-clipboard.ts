import type { SheetCell } from './sheet-model';

/**
 * Home Clipboard + Fill + AutoSum engine (.agents/requirements/sheet-clipboard.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 */

export interface SheetClipboardPayload {
  sourceSheet: string;
  sourceRange: string;
  rows: number;
  columns: number;
  cells: { row: number; column: number; cell: SheetCell }[];
}

export type SheetPasteMode =
  | 'all'
  | 'formulas'
  | 'values'
  | 'formats'
  | 'formulasAndNumberFormats'
  | 'valuesAndNumberFormats'
  | 'allExceptBorders'
  | 'link';

export type SheetPasteOperation = 'none' | 'add' | 'subtract' | 'multiply' | 'divide';

export type SheetFillDirection = 'down' | 'right' | 'up' | 'left';

export type SheetSeriesType = 'linear' | 'growth' | 'date';

export type SheetSeriesDateUnit = 'day' | 'weekday' | 'month' | 'year';

export type SheetAutoSumFunction = 'SUM' | 'AVERAGE' | 'COUNT' | 'MAX' | 'MIN';

export { autoSum } from './auto-sum';
export { copyCells } from './copy-cells';
export { cutCells } from './cut-cells';
export { fillRange } from './fill-range';
export { pasteCells } from './paste-cells';
export { seriesFill } from './series-fill';
