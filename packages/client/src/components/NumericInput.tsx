/**
 * Shared numeric input (UX phases 32 + 34): draft text while editing —
 * nothing commits until blur/Enter, so clearing the field never
 * writes 0. Esc reverts the draft; ArrowUp/Down steps (Shift = ×10);
 * typed units convert (`2s` in a ms field); commit clamps/snaps via
 * the pure engine and reformats in the app locale. Invalid text
 * keeps the previous value and says so. Settings, port fields and
 * the Document insert bars all render this one control.
 *
 * `OptionalNumericInput` (phase 39) is the same control for fields
 * whose value is legitimately unset (`number | null`, e.g. picture
 * size = natural, axis bound = Auto): committing empty text commits
 * `null` and the placeholder shows while unset.
 */
export type NumericInputChromeProps = {
  id?: string | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  unit?: string | undefined;
  placeholder?: string | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
  'aria-label'?: string | undefined;
  'aria-required'?: boolean | undefined;
  'aria-invalid'?: boolean | undefined;
  'aria-describedby'?: string | undefined;
};
