/**
 * Placeholder labels (UX checklist §4, TODO row 39): placeholder text
 * is an example or hint, never the only label — it vanishes as soon
 * as the user types. The shared Input/Textarea call this so a field
 * whose placeholder is its only naming text still carries a
 * persistent accessible name after typing starts.
 *
 * An explicit `aria-label`/`aria-labelledby` always wins, and a
 * field with an `id` is left alone: the id is how a visible
 * `<label htmlFor>` names it, and an aria-label would override that
 * visible label. Example placeholders ("e.g. …", "https://…") name
 * nothing — they show a value shape, not the field — so they return
 * undefined and the caller owes the field a real label.
 */
export interface PlaceholderLabelField {
  placeholder?: string | undefined;
  ariaLabel?: string | undefined;
  ariaLabelledBy?: string | undefined;
  id?: string | undefined;
}

const EXAMPLE_PREFIX = /^(e\.g\.|example\b|https?:\/\/|www\.)/i;

export function placeholderAriaLabel(field: PlaceholderLabelField): string | undefined {
  if (field.ariaLabel?.trim() || field.ariaLabelledBy?.trim() || field.id?.trim()) {
    return undefined;
  }
  const placeholder = field.placeholder?.trim().replace(/[….\s]+$/, '');
  if (!placeholder || EXAMPLE_PREFIX.test(placeholder)) return undefined;
  return placeholder;
}
