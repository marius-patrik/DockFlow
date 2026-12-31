import type { CellValue } from './sheet-calc';

/** Excel criteria matching (SUMIF/COUNTIF/…) and serial-date helpers. */
export function cellToText(value: CellValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}
