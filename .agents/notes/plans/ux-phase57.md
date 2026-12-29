# UX phase 57 — form-error adoption wave 15 (image collaboration)

Contract for the §18 Forms P0 remainder in
`.agents/notes/requirements/ux.md` ("Remaining: the long tail of
smaller forms"), running in parallel with the pile drain.
Measured on dev `b742a5ae9` 2026-12-28: 107
`disabled={…trim()…}` submits in `packages/client/src/**/*.tsx` (ratchet baseline
108, vendor excluded). This wave touches
`packages/client/src/components/image/CollaborationSection.tsx`, verified untouched
by every open `agent/*` branch (558 touched files checked) and not
a #576 constituent.

## Problem

Invite email, redeem token, pin comment, reply and shared-library
name inputs are placeholder-only; Invite / Redeem / Add pin /
Send reply / Share with team sit silently disabled while blank,
with no explanation. Enter does nothing.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an
  inline error after a failed submit, `FormErrorSummary`, failed
  submit focuses the field (`focusFormField`), submit never
  disabled for blank input (pending state still disables), typing
  a valid value clears the error live, submitted state resets on
  a valid submit. Shared `formFieldRequired` message.
- Field ids: `image-collab-invite-email`,
  `image-collab-redeem-token`, `image-collab-comment-body`,
  `image-collab-reply-body`, `image-collab-library-name`.
  Enter and button share one submit path each.
- Silent-disabled ratchet baseline shrinks 108 → 103.
- No new dependencies, settings or profile special cases.
  Client-only; hard-reload to see it.

## Verification

- `bun run preflight`; form-adoption unit tests.
- Manual: Image → Collaboration & cloud → each submit empty
  (explained, focus) → type → submits; Enter behaves the same.
