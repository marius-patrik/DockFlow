import type { FormFieldError, FormFieldErrorEntry } from './form-error-types';

/**
 * The submit-time error list for a form (UX phase 30): real errors
 * only, in field order, messages trimmed, one entry per field
 * (first message wins) so the summary never repeats a field.
 */
export function collectFormErrors(entries: FormFieldErrorEntry[]): FormFieldError[] {
  const seen = new Set<string>();
  const errors: FormFieldError[] = [];
  for (const entry of entries) {
    const message = entry.message?.trim();
    if (!message || seen.has(entry.fieldId)) continue;
    seen.add(entry.fieldId);
    errors.push({ fieldId: entry.fieldId, label: entry.label, message });
  }
  return errors;
}
