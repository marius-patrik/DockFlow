import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  columnIndex,
  columnLetters,
  type SheetScenario,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { type CellValue, SheetCalculator, withComputedValues } from './sheet-calc';

/**
 * Data > What-If Analysis, Consolidate and Flash Fill (slice 20,
 * .agents/requirements/sheet-what-if.md). All processing server-side; the client
 * renders inputs and the returned workbook/stats.
 */

export interface ParsedRef {
  sheetId: string;
  sheetName: string;
  row: number;
  col: number;
  ref: string;
}

export interface GoalSeekResult {
  workbook: SheetWorkbook;
  found: boolean;
  iterations: number;
  changingValue: number;
  resultValue: number;
  targetValue: number;
}

export interface DataTableInput {
  /** Result formula cell, e.g. `Sheet1!B1`. */
  resultCell: string;
  /** Top-left destination of the table layout. */
  destination: string;
  rowInputCell?: string | undefined;
  columnInputCell?: string | undefined;
  rowValues?: number[] | undefined;
  columnValues?: number[] | undefined;
}

export type ConsolidateFunction =
  'sum' | 'average' | 'count' | 'max' | 'min' | 'product' | 'stdDev' | 'var';

export const CONSOLIDATE_FORMULA: Record<ConsolidateFunction, string> = {
  sum: 'SUM',
  average: 'AVERAGE',
  count: 'COUNT',
  max: 'MAX',
  min: 'MIN',
  product: 'PRODUCT',
  stdDev: 'STDEV',
  var: 'VAR',
};

export interface FlashFillResult {
  values: (string | null)[];
  pattern: string;
  matched: number;
  unmatched: number[];
}
