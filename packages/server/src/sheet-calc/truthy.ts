import { FormulaError } from '../sheet-formula-parser';
import type { CellValue } from './part-01';

export function truthy(value: CellValue): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    if (/^true$/i.test(value)) return true;
    if (/^false$/i.test(value)) return false;
  }
  throw new FormulaError('#VALUE!');
}
