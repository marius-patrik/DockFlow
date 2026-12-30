/**
 * Type keyboard increments (parity §10: "Font size/leading keyboard
 * increments per preferences"). The Type preference increments
 * (size/leading/baseline-shift/tracking, §23) existed as data with no
 * stepping engine consuming them; this is that engine. Pure, shared
 * client/server; canvas/panel key wiring remains.
 *
 * Semantics:
 * - One step moves the field by exactly its preference increment;
 *   `steps` coalesces repeated key presses in one call.
 * - Leading 0 is auto (1.2 x fontSize in the model), so stepping
 *   leading materialises from the auto value first; without a font
 *   size to derive it from, the step refuses by name instead of
 *   inventing a base.
 * - Font size and leading must stay positive: a step that would cross
 *   zero refuses and leaves the value unchanged (fail-closed, no
 *   invented clamp bound). Baseline shift and tracking may go
 *   negative, as in Illustrator.
 * - Results are rounded to 4 decimal places so fractional increments
 *   (e.g. 0.1pt) do not accumulate binary float dust into the model.
 */

import type { VectorPreferences } from './workspace';

export type TypeIncrementField = 'fontSize' | 'leading' | 'baselineShift' | 'tracking';

export type TypeIncrementRefusal =
  | 'non-finite-value'
  | 'invalid-direction'
  | 'invalid-steps'
  | 'invalid-increment'
  | 'auto-leading-needs-font-size'
  | 'below-minimum'
  | 'overflow';

export interface TypeIncrementResult {
  ok: boolean;
  field: TypeIncrementField;
  /** Value after the step; the unchanged input when refused. */
  value: number;
  /** Signed amount actually applied (0 when refused). */
  delta: number;
  /** Preference increment used for this field. */
  increment: number;
  /** True when leading stepped from the auto (0) value. */
  materialisedAutoLeading: boolean;
  refusal?: TypeIncrementRefusal | undefined;
}

const INCREMENT_KEY: Record<TypeIncrementField, keyof VectorPreferences['type']> = {
  fontSize: 'sizeIncrement',
  leading: 'leadingIncrement',
  baselineShift: 'baselineShiftIncrement',
  tracking: 'trackingIncrement',
};

/** Preference increment (pt, or thousandths of an em for tracking). */
function typeIncrementFor(prefs: VectorPreferences, field: TypeIncrementField): number {
  return prefs.type[INCREMENT_KEY[field]] as number;
}

const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

/**
 * Step one type field by its preference increment.
 * `direction` is +1 (increase) or -1 (decrease); `steps` defaults to 1.
 * `fontSize` is only needed to materialise auto leading.
 */
export function stepTypeValue(
  prefs: VectorPreferences,
  field: TypeIncrementField,
  current: number,
  direction: 1 | -1,
  options: { steps?: number | undefined; fontSize?: number | undefined } = {},
): TypeIncrementResult {
  const increment = typeIncrementFor(prefs, field);
  const refuse = (refusal: TypeIncrementRefusal): TypeIncrementResult => ({
    ok: false,
    field,
    value: current,
    delta: 0,
    increment,
    materialisedAutoLeading: false,
    refusal,
  });

  if (!Number.isFinite(current)) return refuse('non-finite-value');
  if (direction !== 1 && direction !== -1) return refuse('invalid-direction');
  const steps = options.steps ?? 1;
  if (!Number.isInteger(steps) || steps < 1) return refuse('invalid-steps');
  if (!Number.isFinite(increment) || increment <= 0) return refuse('invalid-increment');

  let base = current;
  let materialisedAutoLeading = false;
  if (field === 'leading' && current === 0) {
    const fontSize = options.fontSize;
    if (fontSize === undefined || !Number.isFinite(fontSize) || fontSize <= 0) {
      return refuse('auto-leading-needs-font-size');
    }
    base = fontSize * 1.2;
    materialisedAutoLeading = true;
  }
  if ((field === 'fontSize' || field === 'leading') && base <= 0) {
    return refuse('below-minimum');
  }

  const value = round4(base + direction * steps * increment);
  if (!Number.isFinite(value)) return refuse('overflow');
  if ((field === 'fontSize' || field === 'leading') && value <= 0) {
    return refuse('below-minimum');
  }
  return {
    ok: true,
    field,
    value,
    delta: round4(value - base),
    increment,
    materialisedAutoLeading,
  };
}
