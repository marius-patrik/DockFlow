# UX phase 45 — form-error adoption wave 3 (rename / branch / pull request)

Contract for the §18 Forms P0 remainder in `.agents/notes/requirements/ux.md`
("Remaining: the long tail of smaller forms"), after phase 30 built
the shared `FormErrorSummary`/`RequiredMark` + `packages/client/src/lib/form-errors/`
engine (auth dialog) and phase 31 adopted it in the database
connection, create-table and SSH-host forms. Phases 37/40/41/43/44
(numeric-input waves, merge-pending) touch none of these files.

## Problem

Three everyday dialogs still explain nothing when their one required
field is empty — the submit button just sits disabled:

- Rename conversation (`chat/conversation-dialogs.tsx`): no visible
  label at all (title + bare input), Rename disabled while blank.
- Branch from issue (`github/branch-from-issue.tsx`): label exists,
  but no required marker and Create & checkout disabled while blank.
- Create pull request (`source-control/GitHubSection.tsx`): title and
  body are placeholder-only labels (§18: placeholder is an example,
  never the only label), Create disabled while the title is blank
  **or** the base equals the head branch, with no explanation of
  either.

## Contract

- One general validator joins the engine:
  `packages/client/src/lib/form-errors/validate-required-text.ts` —
  `validateRequiredText(entries, requiredMessage)` maps
  `{fieldId, label, value}` entries to `FormFieldError[]` via
  `collectFormErrors` (blank/whitespace-only is invalid, field order
  preserved). Future small forms reuse it instead of hand-rolling.
- Each dialog: visible label + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` wired to an inline error that
  appears after a failed submit attempt, `FormErrorSummary` at the
  top of the form, failed submit focuses the first invalid field
  (`firstFormErrorFieldId` + `focusFormField`), and the submit button
  is disabled only while busy/pending so an empty submit explains
  itself. Typing a valid value clears its error live (errors derive
  from current values once submitted).
- Rename: label "Conversation name" (`conversation-rename-name`),
  form submit validates before `onRenameSubmit`.
- Branch from issue: "Branch name" gains the required marker
  (`issue-branch-name` id unchanged); create validates first.
- Create pull request: visible Title (required) and Description
  (optional, no marker) labels replace placeholder-only labelling;
  placeholders stay as examples. Base-equals-head becomes a real
  form error on the Base field (`pr-base`) with a localised message
  (`formPrBaseSame`, EN/CS/SK) instead of a silently disabled
  button; it is reported in field order (Base before Title).
  Submitted state resets when the dialog reopens.
- No new dependencies, settings or profile special cases.
  Client-only; hard-reload to see it.

## Verification

- Unit tests: `validateRequiredText` (blank/whitespace/order/valid)
  plus wiring pins for the three dialogs in
  `.dev/tests/unit/form-adoption.test.ts`; i18n parity for the new key.
- Biome clean on touched files; bun-build syntax ok for touched
  components. Full tsc/headless screenshot under parallel load is
  the standing caveat.
- Manual: Chat → rename a conversation, clear the name, submit
  (summary + inline error, focus returns to the field), type a name
  (error clears), submit. Repository issue → Create branch, clear
  the name, Create & checkout (explained), restore, create.
  Source Control → Create pull request, clear the title, submit
  (Title error), pick the head branch as base if offered / submit
  with base = head (Base error), fix both, create.
