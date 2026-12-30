import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';
import { MAX_LINK_CELLS } from '@dockflow/plugin-sheet/functions/sheet-links';
import { parseA1Range } from './parse-a1-range';

export function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  const cells = (range.endRow - range.startRow + 1) * (range.endColumn - range.startColumn + 1);
  if (cells > MAX_LINK_CELLS) throw new Error(`Hyperlink range too large: ${text}`);
  return range;
}
