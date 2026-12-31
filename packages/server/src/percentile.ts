import { FormulaError } from './sheet-formula-parser';

export function percentile(xs: number[], k: number, exc: boolean): number {
  if (!xs.length || k < 0 || k > 1) throw new FormulaError('#NUM!');
  const s = [...xs].sort((a, b) => a - b);
  const rank = exc ? k * (s.length + 1) : k * (s.length - 1);
  const lo = exc ? Math.floor(rank) - 1 : Math.floor(rank);
  const frac = exc ? rank - Math.floor(rank) : rank - lo;
  if (lo < 0 || lo >= s.length) throw new FormulaError('#NUM!');
  const hi = Math.min(lo + 1, s.length - 1);
  return (s[lo] ?? 0) + frac * ((s[hi] ?? 0) - (s[lo] ?? 0));
}
