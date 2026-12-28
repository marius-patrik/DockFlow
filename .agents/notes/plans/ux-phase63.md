# UX phase 63 — form-error adoption wave 21 (CAD collaboration)

Contract for the §18 Forms TODO remainder in
`.agents/notes/UX-IMPROVEMENTS.md`. Claim-checked 2026-12-28:
files with more silent-disabled submits are claimed by open
`agent/*` branches; next unclaimed file is
`cad/CollaborationSection.tsx` (3 silent-disabled submits,
untouched by every open `agent/*` branch).

## Problem

Add comment, Queue offline and Reply sat silently disabled while
their inputs were blank (Queue offline also while the design had
no saved version), Share sat disabled for a non-email, inputs were
placeholder/aria-label-only and Enter did nothing.

## Contract

- Visible associated labels + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` to an inline error after a
  failed submit, `FormErrorSummary`, failed submit focuses the
  field (`focusFormField`), submit never disabled for blank or
  invalid input (pending only), typing a valid value clears the
  error live, shared `formFieldRequired`. Invalid share email and
  queue-without-saved-version explain via
  `cadCollab.emailInvalid` / `cadCollab.queueNeedsSavedVersion`
  (EN/CS/SK).
- Field ids: `cad-collab-email`, `cad-collab-comment`,
  `cad-collab-reply-<comment id>`. Enter and each button share
  one submit path per form.
- Validation is the pure `cadCollaborationFormErrors` in
  `src/lib/cad/`, unit-tested for the errors each form produces
  and the valid values that clear them.
- Silent-disabled count in this file: 3 → 0; ratchet baseline
  108 → 105.
- No new dependencies or profile special cases. Client-only;
  hard-reload to see it.

## Verification

- `bun run preflight`; cad-collaboration-form-errors and
  form-errors unit tests.
- Manual: CAD → Collaboration → Share blank/invalid email
  (explained, focus) → valid email shares; Comment blank
  (explained) → text, Enter posts; Queue offline blank/unsaved
  (explained) → saved design queues; Reply blank (explained) →
  text, Enter replies.
