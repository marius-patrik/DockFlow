import { parseA1Range } from './parse-a1-range';
import type { SheetRange } from './sheet-a1-range';
import { MAX_LINK_CELLS } from './sheet-links';

export function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  const cells = (range.endRow - range.startRow + 1) * (range.endColumn - range.startColumn + 1);
  if (cells > MAX_LINK_CELLS) throw new Error(`Hyperlink range too large: ${text}`);
  return range;
}
