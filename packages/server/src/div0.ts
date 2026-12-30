import { FormulaError } from './sheet-formula-parser';

export const div0 = () => {
  throw new FormulaError('#DIV/0!');
};
