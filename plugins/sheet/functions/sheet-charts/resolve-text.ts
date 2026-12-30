import { parseA1Range } from '../parse-a1-range';
import type { SheetWorksheet } from '../sheet-model';
import { cellValue } from './cell-value';

export function resolveText(
  sheet: SheetWorksheet,
  refText?: string,
  fallback?: string,
): string | undefined {
  if (refText) {
    const range = parseA1Range(refText);
    if (range) {
      const value = cellValue(sheet, range.startRow, range.startColumn);
      if (value !== null && value !== '') return String(value);
    }
  }
  return fallback;
}
