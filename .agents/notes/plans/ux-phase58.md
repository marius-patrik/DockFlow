# UX phase 58 — form-error adoption wave 16 (repository settings)

Contract for the §18 Forms TODO remainder in
`.agents/notes/UX-IMPROVEMENTS.md`. Claim-checked 2026-12-28:
`src/components/video/VideoNetworkSection.tsx` (6) is touched by
mega-batch/native-title branches; next unclaimed file is
`src/components/github/settings.tsx` (4 silent-disabled submits,
untouched by every open `agent/*` branch).

## Problem

Save general settings, Add collaborator, Create ruleset and
Add webhook sat silently disabled while required fields were
blank, with placeholder-only inputs and no explanation. Enter
did nothing.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an
  inline error after a failed submit, `FormErrorSummary`, failed
  submit focuses the field (`focusFormField`), submit never
  disabled for blank input (pending still disables), typing a
  valid value clears the error live, shared `formFieldRequired`.
  Ruleset with no rule selected explains via
  `rulesetRulesRequired` (EN/CS/SK).
- Field ids: `repo-settings-name`,
  `repo-settings-default-branch`, `repo-settings-username`,
  `repo-settings-ruleset-name`, `repo-settings-webhook-url`.
  Enter and button share one submit path each.
- Silent-disabled ratchet baseline shrinks 108 → 104.
- No new dependencies or profile special cases. Client-only;
  hard-reload to see it.

## Verification

- `bun run preflight`; form-adoption/form-errors unit tests.
- Manual: Repository → Settings → each submit empty (explained,
  focus) → type → submits; Enter behaves the same.
