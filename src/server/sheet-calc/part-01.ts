import { cellToText } from '../sheet-criteria';
import { FormulaError } from '../sheet-formula-parser';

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

/** Decimals a number-format pattern displays; null = leave value alone. */
export function displayedDecimals(pattern: string | undefined): number | null {
  if (!pattern || /^general$/i.test(pattern.trim())) return null;
  const section = pattern
    .split(';')[0]!
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '');
  if (/E[+-]0/i.test(section) || section.includes('/')) return null;
  if (/[ymdhHs]/.test(section) && !/[0#]/.test(section)) return null;
  const dot = section.indexOf('.');
  if (dot === -1) return /[0#]/.test(section) ? 0 : null;
  const decimals = /^[0#?]+/.exec(section.slice(dot + 1))?.[0].length ?? 0;
  return section.includes('%') ? decimals + 2 : decimals;
}

export function toNumber(value: CellValue): number {
  if (value === null || value === '') return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const n = Number(value);
  if (Number.isNaN(n)) throw new FormulaError('#VALUE!');
  return n;
}
export const toText = cellToText;
export function truthy(value: CellValue): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    if (/^true$/i.test(value)) return true;
    if (/^false$/i.test(value)) return false;
  }
  throw new FormulaError('#VALUE!');
}
