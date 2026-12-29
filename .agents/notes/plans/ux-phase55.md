# UX phase 55 — form-error adoption wave 13 (Document open path/URL, style set)

Contract for the §18 Forms P0 remainder in
`.agents/notes/requirements/ux.md`, after wave 12 (phase 54, same
PR batch). Files verified untouched by open PRs into `dev`.

## Problem

- Document empty state (`packages/client/src/panels/DocumentEmptyState.tsx`):
  open-by-path and open-by-URL inputs are placeholder-only, Open
  disabled while blank, Enter silently does nothing while blank.
- Document styles pane (`DocumentStylesPane.tsx`): new style-set
  name is placeholder/aria-label-only, Save-as-set disabled while
  blank, Enter does nothing.

## Contract

- Same as phase 54: visible label + `RequiredMark`, aria wiring,
  inline + summary errors, focus first invalid, submit disabled
  only while pending (never for invalid input), live clear,
  submitted resets on success, shared `formFieldRequired`,
  existing localised label keys (with their English fallbacks).
- Field ids: `document-open-path`, `document-open-url`,
  `document-new-style-set-name`. Enter and button share one
  submit path each.
- No new dependencies, settings, i18n keys or profile cases.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts`; preflight.
- Manual: Document new tab → Open path empty (explained, focus)
  → type path → opens; same URL. Styles pane → Save as set empty
  (explained) → type → saves.
