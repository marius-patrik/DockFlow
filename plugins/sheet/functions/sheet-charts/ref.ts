import { formatA1Range } from '../format-a1-range';
import type { SheetRange } from '../sheet-a1-range';

export const ref = (range: SheetRange) => formatA1Range(range);
