import { parseA1Range } from './parse-a1-range';
import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';

export function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  if (range.endRow - range.startRow > 100_000 || range.endColumn - range.startColumn > 16_383) {
    throw new Error(`Range too large: ${text}`);
  }
  return range;
}
