import { parseNumericInput } from './parse-numeric-input';
import { stepDecimals } from './step-decimals';

/**
 * Commit typed text to a numeric field value (UX phase 32):
 * parse, snap to step (anchored at min when present), clamp to
 * min/max, round float noise away. Null when unparseable.
 */
export function commitNumericInput(
  text: string,
  field: {
    unit?: string | undefined;
    min?: number | undefined;
    max?: number | undefined;
    step?: number | undefined;
  },
): number | null {
  const parsed = parseNumericInput(text, field.unit);
  if (parsed === null) return null;
  const step = field.step && field.step > 0 ? field.step : 1;
  const anchor = field.min ?? 0;
  let value = anchor + Math.round((parsed - anchor) / step) * step;
  if (field.min !== undefined) value = Math.max(field.min, value);
  if (field.max !== undefined) value = Math.min(field.max, value);
  // A bound finer than the step (radius floor 0.001, step 0.01)
  // survives the float-noise rounding.
  const decimals = Math.max(
    stepDecimals(step),
    field.min === undefined ? 0 : stepDecimals(field.min),
    field.max === undefined ? 0 : stepDecimals(field.max),
  );
  return Number(value.toFixed(decimals));
}
