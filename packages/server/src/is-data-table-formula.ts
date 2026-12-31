/** Data-table array formula `{=TABLE(A1)}` / `=TABLE(,B2)`. */
export function isDataTableFormula(formula: string): boolean {
  return /^\{?\s*=?\s*TABLE\s*\(/i.test(formula.trim());
}
