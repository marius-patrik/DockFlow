# UX phase 30 — form error summary + focus first error

Contract for §18 Forms P0 "Labels always visible; required/optional
marked; errors inline at the field + summary on submit; focus moves
to first error" in `.agents/notes/requirements/ux.md`. Phase 29 fixed the
keyboard/autofill contract of every shared field; this phase fixes
what happens when a submit fails validation.

## Problem

The sign-in/up dialog validates inline (phase 7: per-field messages,
`aria-invalid`, `aria-describedby`), but on a failed submit nothing
moves: focus stays on the submit button, there is no summary of what
is wrong, required fields are unmarked, and the submit button is
disabled while a field is empty — so the empty-field errors are
unreachable and the user gets no explanation at all. Every other
form in the app would have to reinvent the same summary/focus
behaviour.

## Contract

- **Pure engine** `packages/client/src/lib/form-errors/` (one function per file):
  - `collectFormErrors(entries)` takes ordered
    `{ fieldId, label, message }` entries (message may be
    null/undefined/blank) and returns the real errors in field
    order, trimmed, de-duplicated by field (first message wins).
  - `firstFormErrorFieldId(errors)` returns the field to focus, or
    null when the form is valid.
- **Shared component** `packages/client/src/components/FormErrorSummary.tsx`:
  renders nothing when valid; otherwise a `role="alert"` summary
  (localised heading EN/CS/SK) listing each error as a button that
  focuses its field (`focusFormField(fieldId)` scrolls it into view
  and focuses it). Semantic theme tokens only; profiles restyle it
  as data, no profile special cases.
- **Auth dialog wiring**: email/password labels carry a visible
  required marker + `aria-required`; the submit button is disabled
  only while busy, so an empty/invalid submit explains itself —
  inline errors appear, the summary lists them, and focus moves to
  the first invalid field. Server errors keep their existing alert.
- No new dependencies or settings. New i18n keys:
  `formErrorSummary` heading + `formRequired` marker label.

## Verification

Unit tests (`.dev/tests/unit/form-errors.test.ts`): collection filters
null/blank messages, preserves field order, trims, de-duplicates by
field; first-error selection incl. the valid-form null case.
