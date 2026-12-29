# UX phase 47 — form-error adoption wave 5 (add column / rename column / smart playlist)

Contract for the §18 Forms P0 remainder in `.agents/notes/requirements/ux.md`
("Remaining: the long tail of smaller forms"), after phase 30 built
the shared `FormErrorSummary`/`RequiredMark` + `packages/client/src/lib/form-errors/`
engine, phase 31 adopted it in database/SSH forms, phase 45
(merge-pending) in rename-conversation/branch-from-issue/create-PR,
and phase 46 in OTP paste-URI/create-style/new-comment. This wave
touches none of those files.

## Problem

Three everyday small forms still fail silently:

- Database add column (`database/structure-tab.tsx`): `ColumnFields`
  already supports `nameId`/`nameError` (phase 31 create-table), but
  this dialog passes neither — Add column is disabled while the name
  is blank, unexplained.
- Database rename column (same file): the input has no visible
  label at all, and Rename is disabled while blank.
- Music smart playlist (`music/music-smart-playlist.tsx`): the name
  field is placeholder-only (§18: placeholder is an example, never
  the only label) and Save is disabled while blank.

## Contract

- Each form: visible label + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` wired to an inline error that
  appears after a failed submit attempt, `FormErrorSummary` at the
  top of the form, failed submit focuses the invalid field
  (`focusFormField`), and the submit button is no longer disabled
  for invalid input (only while a mutation is pending) so an
  empty submit explains itself. Typing a valid value clears its
  error live (errors derive from current values once submitted).
  Submitted state resets on cancel/close/success.
- Add column: field id `database-add-column-name`, label "Name",
  blank explains itself with the shared `formFieldRequired`.
- Rename column: visible "Column name" label, field id
  `database-rename-column-name`, same required message.
- Smart playlist: visible label reusing `music.newPlaylist`, field
  id `music-smart-playlist-name`, same required message.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Wiring pins for the three forms in
  `.dev/tests/unit/form-adoption.test.ts`.
- Biome clean on touched files; bun-build syntax ok for touched
  components.
- Manual: Database → table → Structure → Add column → submit with
  empty name (summary + inline error, focus in field), type a name
  (error clears), add. Rename column → clear name → Rename
  (explained), restore, rename. Music → smart playlist → Save with
  empty name (explained), type a name (error clears), save.
