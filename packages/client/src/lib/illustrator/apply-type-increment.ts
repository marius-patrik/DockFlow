/**
 * Apply a type keyboard increment to character attributes (parity
 * §10; stepping semantics in step-type-value.ts). Pure; canvas/panel
 * key wiring remains.
 */

import type { CharacterAttrs } from './model';
import {
  stepTypeValue,
  type TypeIncrementField,
  type TypeIncrementResult,
} from './step-type-value';
import type { VectorPreferences } from './workspace';

/**
 * Step a field on character attributes, returning a copy; the input
 * is never mutated and a refused step returns it unchanged (same
 * reference, so callers can skip dirty-marking).
 */
export function applyTypeIncrement(
  prefs: VectorPreferences,
  attrs: CharacterAttrs,
  field: TypeIncrementField,
  direction: 1 | -1,
  options: { steps?: number | undefined } = {},
): { attrs: CharacterAttrs; result: TypeIncrementResult } {
  const result = stepTypeValue(prefs, field, attrs[field], direction, {
    steps: options.steps,
    fontSize: attrs.fontSize,
  });
  if (!result.ok) return { attrs, result };
  return { attrs: { ...attrs, [field]: result.value }, result };
}
