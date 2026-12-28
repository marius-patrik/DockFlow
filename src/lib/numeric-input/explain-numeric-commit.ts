import { commitNumericInput } from './commit-numeric-input';
import { parseNumericInput } from './parse-numeric-input';

export type NumericAdjustment = 'clamped-to-min' | 'clamped-to-max' | 'snapped-to-step';

export interface ExplainedNumericCommit {
  /** The value that commits (same result as commitNumericInput). */
  value: number;
  /** What the user typed, in the field unit, before snap/clamp. */
  entered: number;
  /** Why value differs from entered; null when it commits as typed. */
  adjustment: NumericAdjustment | null;
}

/**
 * Commit with its explanation (UX §15: validation inline with
 * recovery, never a silent clamp). The shared NumericInput renders
 * the adjustment next to the field so a typed 999 in a 0–100 field
 * visibly becomes 100 instead of quietly changing meaning.
 */
export function explainNumericCommit(
  text: string,
  field: {
    unit?: string | undefined;
    min?: number | undefined;
    max?: number | undefined;
    step?: number | undefined;
  },
): ExplainedNumericCommit | null {
  const entered = parseNumericInput(text, field.unit);
  const value = commitNumericInput(text, field);
  if (entered === null || value === null) return null;
  let adjustment: NumericAdjustment | null = null;
  if (value !== entered) {
    if (field.min !== undefined && entered < field.min && value === field.min) {
      adjustment = 'clamped-to-min';
    } else if (field.max !== undefined && entered > field.max && value === field.max) {
      adjustment = 'clamped-to-max';
    } else {
      adjustment = 'snapped-to-step';
    }
  }
  return { value, entered, adjustment };
}
