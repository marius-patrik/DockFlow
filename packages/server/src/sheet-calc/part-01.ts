import { cellToText } from '../sheet-criteria';

export type CellValue = string | number | boolean | null;

export interface ComputedCell {
  sheet: string;
  ref: string;
  value: CellValue;
  error?: string | undefined;
}

/** Calculation options (slice 19); defaults read workbook.calculation. */
export interface SheetCalculatorOptions {
  /** Seed values keyed `sheetId:row:col` for iterative passes. */
  seed?: Map<string, CellValue>;
  /** Circular refs read their seed (or 0) instead of throwing #CYCLE!. */
  iterative?: boolean;
  date1904?: boolean;
  precisionAsDisplayed?: boolean;
}

/** Days between the 1900 and 1904 Excel date systems. */
export const DATE1904_OFFSET = 1462;

export const toText = cellToText;
