/** One field's validation state, in the form's visual order. */
export interface FormFieldErrorEntry {
  /** DOM id of the field control — the summary focuses it. */
  fieldId: string;
  /** Visible field label, named in the summary line. */
  label: string;
  /** Inline error message; null/undefined/blank means valid. */
  message: string | null | undefined;
}

/** A real validation error: entry with a non-blank message. */
export interface FormFieldError {
  fieldId: string;
  label: string;
  message: string;
}
