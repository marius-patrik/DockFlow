import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';

export function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  return range;
}
