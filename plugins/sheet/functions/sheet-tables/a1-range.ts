import type { SheetRange } from '../sheet-a1-range';
import { columnLetters } from '../sheet-model';
import { sheetQualifier } from './sheet-qualifier';

export function a1Range(sheetName: string, range: SheetRange): string {
  const start = `$${columnLetters(range.startColumn)}$${range.startRow + 1}`;
  const end = `$${columnLetters(range.endColumn)}$${range.endRow + 1}`;
  return `${sheetQualifier(sheetName)}${start === end ? start : `${start}:${end}`}`;
}
