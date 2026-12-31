import { FormulaError } from './sheet-formula-parser';
import type { FnValue } from './sheet-functions-shared';

export const n = (v: FnValue | undefined): number => {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const x = Number(v);
  if (Number.isNaN(x)) throw new FormulaError('#VALUE!');
  return x;
};
