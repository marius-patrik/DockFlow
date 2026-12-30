import { FormulaError } from './sheet-formula-parser';

export const fact = (x: number): number => {
  if (x < 0) throw new FormulaError('#NUM!');
  let r = 1;
  for (let i = 2; i <= Math.trunc(x); i++) r *= i;
  return r;
};
