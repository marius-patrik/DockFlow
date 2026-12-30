import { nums } from './nums';
import { evaluateFinancialFunction } from './sheet-functions-financial';
import { evaluateGeneralFunction } from './sheet-functions-general';
import type { FnValue } from './sheet-functions-shared';

export type { FnValue } from './sheet-functions-shared';

/**
 * Extended Excel function library (.agents/notes/requirements/sheet-functions.md).
 * Pure evaluator for names the core switch in sheet-calc.ts does not
 * handle; returns undefined for unknown names so the caller can raise
 * #NAME?. Grids are per-argument 2-D values for matrix/database fns.
 */

export function evaluateExtendedFunction(
  name: string,
  values: FnValue[],
  grids: FnValue[][][],
  scalars: FnValue[] = [],
): FnValue | undefined {
  const args = {
    name,
    values,
    grids,
    scalars,
    xs: nums(values),
    a: scalars[0] ?? values[0],
    b: scalars[1] ?? values[1],
  };
  return evaluateGeneralFunction(args) ?? evaluateFinancialFunction(args);
}
