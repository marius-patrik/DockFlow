import { FormulaError } from './sheet-formula-parser';
import type { Cx, FnValue } from './sheet-functions-shared';
import { text } from './text';

export const parseCx = (v: FnValue | undefined): Cx => {
  if (typeof v === 'number') return { re: v, im: 0 };
  const s = text(v).replace(/\s/g, '');
  const m = s.match(/^([+-]?[\d.]+)?([+-][\d.]+)?[ij]$/);
  if (m) return { re: m[1] ? Number(m[1]) : 0, im: m[2] ? Number(m[2]) : 1 };
  const r = Number(s);
  if (Number.isNaN(r)) throw new FormulaError('#VALUE!');
  return { re: r, im: 0 };
};
