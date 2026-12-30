import { formatA1Range, type SheetRange } from '../sheet-a1-range';

export const ref = (range: SheetRange) => formatA1Range(range);
