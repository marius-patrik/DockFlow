import { FormulaError } from '../sheet-formula-parser';
import type { CellValue } from './part-01';

export function toNumber(value: CellValue): number {
  if (value === null || value === '') return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const n = Number(value);
  if (Number.isNaN(n)) throw new FormulaError('#VALUE!');
  return n;
}
