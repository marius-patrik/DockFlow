import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';
import { parseA1Range } from './parse-a1-range';

export function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  return range;
}
