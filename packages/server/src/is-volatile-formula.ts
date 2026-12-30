import { VOLATILE_FUNCTIONS } from './sheet-calculation';

export function isVolatileFormula(formula: string): boolean {
  const src = formula.replace(/"[^"]*"/g, '""');
  return VOLATILE_FUNCTIONS.some((name) =>
    new RegExp(`(^|[^A-Za-z0-9_.])${name}\\s*\\(`, 'i').test(src),
  );
}
