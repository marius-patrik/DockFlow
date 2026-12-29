# UX phase 53 — form-error adoption wave 11 (GitHub team, Actions secret/variable)

Contract for the §18 Forms P0 remainder in `.agents/notes/UX-IMPROVEMENTS.md`
("Remaining: the long tail of smaller forms"), after waves 45–52.
This wave touches files no unmerged branch touches (verified against
every unmerged branch's diff).

## Problem

- GitHub create/edit team dialog (`github/orgs.tsx`): name is
  placeholder/aria-label-only, submit disabled while blank with no
  explanation, Enter does nothing.
- Actions secret form (`github/settings-actions.tsx`): name and
  value are placeholder-only, Save disabled while either is blank.
- Actions variable form (same file): name placeholder-only, Save
  disabled while blank (value may legitimately be empty).

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an inline
  error after a failed submit, `FormErrorSummary`, failed submit
  focuses the first invalid field (`focusFormField`), submit no
  longer disabled for invalid input (only while pending), typing a
  valid value clears the error live, submitted state resets on
  success. Shared `formFieldRequired` message (EN/CS/SK); labels
  reuse existing localised keys.
- Team: field id `github-team-name`; Enter and button share one
  submit path.
- Secret: field ids `github-secret-name`, `github-secret-value`;
  both required, errors in field order.
- Variable: field id `github-variable-name`; name required, value
  stays optional.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts`.
- Biome clean on touched files; bun-build syntax ok.
- Manual: Repository → Organizations → New team → clear name →
  Enter/Create (explained, focus) → type → creates. Settings →
  Actions secrets: Save empty (both fields explained), name only
  (value explained), both filled (saves). Variable: Save empty
  (explained), name only (saves with empty value).
