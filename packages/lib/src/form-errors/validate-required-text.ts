import { collectFormErrors } from './collect-form-errors';
import type { FormFieldError } from './form-error-types';

/** One required text field: where it lives, its label, its value. */
export interface RequiredTextEntry {
  /** DOM id of the field control — the summary focuses it. */
  fieldId: string;
  /** Visible field label, named in the summary line. */
  label: string;
  /** Current field value; blank or whitespace-only is invalid. */
  value: string;
}

/**
 * Required-text validation for small forms (UX phase 45): every
 * blank entry reports the shared required message, in field order,
 * so rename/branch/title dialogs explain an empty submit instead of
 * sitting on a silently disabled button.
 */
export function validateRequiredText(
  entries: RequiredTextEntry[],
  requiredMessage: string,
): FormFieldError[] {
  return collectFormErrors(
    entries.map((entry) => ({
      fieldId: entry.fieldId,
      label: entry.label,
      message: entry.value.trim() ? null : requiredMessage,
    })),
  );
}
