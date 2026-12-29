# UX phase 54 — form-error adoption wave 12 (thread label/milestone, sheet theme, music metadata)

Contract for the §18 Forms P0 remainder in
`.agents/notes/requirements/ux.md` ("Remaining: the long tail of
smaller forms"), after waves 45–53. Measured on dev 2026-12-28:
107 `disabled={…trim()…}` silent-disabled submits remain in
non-vendor `packages/client/src/**/*.tsx`. This wave touches files no open PR
touches (verified against the file lists of all 19 open PRs into
`dev`).

## Problem

- GitHub thread meta (`github/thread-meta/part-01.tsx`): new-label
  and new-milestone names are placeholder/aria-label-only, submit
  disabled while blank with no explanation, Enter does nothing.
- Sheet themes (`sheet/sheet-themes-section.tsx`): custom theme
  name is placeholder-only, Save disabled while blank.
- Music metadata (`music/music-metadata-view.tsx`): artwork URL
  and genre rename from/to are placeholder-only, submits disabled
  while blank with no explanation.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an inline
  error after a failed submit, `FormErrorSummary`, failed submit
  focuses the first invalid field (`focusFormField`), submit no
  longer disabled for invalid input (only while pending), typing a
  valid value clears the error live, submitted state resets on
  success. Shared `formFieldRequired` message (EN/CS/SK); labels
  reuse existing localised keys.
- Thread label: field id `github-new-label-name`; Enter and button
  share one submit path. Milestone: `github-new-milestone-title`,
  same.
- Sheet theme: field id `sheet-custom-theme-name`; Enter and
  button share one submit path.
- Music artwork: field id `music-artwork-url`. Genre rename:
  `music-genre-from` / `music-genre-to`, both required, errors in
  field order.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts`.
- Biome clean on touched files; unit test file green.
- Manual: issue/PR sidebar → New label empty → Enter/button
  (explained, focus) → type → creates; same for milestone.
  Sheet → Page Layout → Themes → Save custom empty (explained) →
  type → saves. Music → Metadata → artwork-from-URL empty
  (explained); genre rename empty/one-sided (explained in order)
  → both filled → renames.
