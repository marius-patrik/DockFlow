# UX phase 46 — form-error adoption wave 4 (OTP URI / create style / comment)

Contract for the §18 Forms P0 remainder in `.agents/notes/requirements/ux.md`
("Remaining: the long tail of smaller forms"), after phase 30 built
the shared `FormErrorSummary`/`RequiredMark` + `packages/client/src/lib/form-errors/`
engine, phase 31 adopted it in database/SSH forms, and phase 45
(merge-pending, `agent/ux-phase45`) adopted it in rename-conversation,
branch-from-issue and create-PR. This wave touches none of phase 45's
files and reuses `collectFormErrors` directly (phase 45's
`validateRequiredText` helper lands with that branch).

## Problem

Three everyday small forms still fail silently:

- Keychain OTP paste-URI (`keychain/item-editor.tsx`): Apply is
  disabled while blank, and an unparseable URI is a silent no-op —
  the user cannot tell whether anything happened.
- Document create style from selection
  (`document/DocumentStylesPane.tsx`): the name field is
  placeholder-only (§18: placeholder is an example, never the only
  label), and Create is disabled while the name is blank **or** no
  formatting is captured, with neither explained.
- Document new comment (`document/DocumentSidebar.tsx`): the comment
  box is placeholder-only and Comment is disabled while blank.

## Contract

- Each form: visible label + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` wired to an inline error that
  appears after a failed submit attempt, `FormErrorSummary` at the
  top of the form, failed submit focuses the first invalid field
  (`firstFormErrorFieldId` + `focusFormField`), and the submit button
  is no longer disabled for invalid input so an empty/invalid submit
  explains itself. Typing a valid value clears its error live
  (errors derive from current values once submitted).
- OTP URI: field id `keychain-otp-paste-uri`; blank explains itself
  with the shared `formFieldRequired`; a non-blank value
  `parseOtpInput` rejects gets a localised invalid-URI message
  (`keychain.otp.invalidUri`, EN/CS/SK) instead of a silent no-op.
  A valid URI applies and clears as before.
- Create style: visible "Style name" label (existing
  `document.styleName` key) + required marker, field id
  `document-new-style-name`; missing captured formatting becomes a
  real form error on that field with a localised message
  (`document.createStyleNoSelection`, EN/CS/SK) reported after the
  blank-name error in field order.
- New comment: visible "Comment" label (existing
  `document.addComment` key) + required marker, field id
  `document-new-comment`; submitted state resets on cancel/add.
- No new dependencies, settings or profile special cases.
  Client-only; hard-reload to see it.

## Verification

- Wiring pins for the three forms in
  `.dev/tests/unit/form-adoption.test.ts` (new file; phase 45 adds its
  own pins to the same path — union-merge keeps both suites);
  i18n parity for the new keys.
- Biome clean on touched files; bun-build syntax ok for touched
  components.
- Manual: Keychain → edit an OTP item → Apply with empty field
  (explained), paste `not-a-uri` → Apply (invalid-URI error, focus
  returns), paste a valid `otpauth://` URI → applies. Document →
  Styles → Create with empty name (explained); name with no
  selection formatting captured (explained). Document → Comments →
  Comment with empty box (explained), type text (error clears).
