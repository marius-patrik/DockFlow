import { parseA1Range } from '../parse-a1-range';
import type { SheetRange } from '../sheet-a1-range';

export function parseRange(text: string, what: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid ${what} range: ${text}`);
  if (range.endRow > 1_048_575 || range.endColumn > 16_383)
    throw new Error(`Range too large: ${text}`);
  return range;
}
