import type { FormFieldError } from './form-error-types';

/**
 * Where focus goes after a failed submit (UX phase 30): the first
 * invalid field in visual order, or null when the form is valid
 * and focus stays where it is.
 */
export function firstFormErrorFieldId(errors: FormFieldError[]): string | null {
  return errors[0]?.fieldId ?? null;
}
