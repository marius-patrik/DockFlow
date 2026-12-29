# UX phase 50 — form-error adoption wave 8 (new branch / rename table / new playlist)

Contract for the §18 Forms P0 remainder in `.agents/notes/UX-IMPROVEMENTS.md`
("Remaining: the long tail of smaller forms"), after phases 30/31
built/adopted the shared engine and waves 45–49 covered
chat/GitHub, Keychain/Document, Database/Music, CAD/PDF/releases and
3D/CAD-customisation. This wave touches none of those files.

## Problem

- Source Control new branch (`panels/GitPanel.tsx`): the field is
  labelled, but Create & checkout is disabled while blank with no
  explanation, and Enter on a blank name silently does nothing.
- Database rename table (`panels/DatabasePanel.tsx`): the field has
  no visible label at all and Rename is disabled while blank.
- Video new playlist (`video/VideoLibrarySidebar.tsx`): the field is
  aria-label/placeholder-only and Add is disabled while blank.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an inline
  error after a failed submit, `FormErrorSummary`, failed submit
  focuses the field (`focusFormField`), submit no longer disabled
  for invalid input (only while its mutation is pending), typing a
  valid value clears the error live (errors derive from current
  values once submitted), submitted state resets on success/close.
  Shared `formFieldRequired` message (EN/CS/SK); panel labels stay
  in the panels' existing language.
- New branch: existing field id `git-new-branch`; Enter and the
  button share one submit path, so a blank Enter explains itself
  exactly like a blank click. Smart-default hint stays.
- Rename table: field id `database-rename-table`, visible
  "Table name" label; reopening for another table starts clean.
- New playlist: field id `video-playlist-name`, visible
  "Playlist name" label, placeholder kept as example; the Smart
  playlist button is untouched (it needs no name).
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts` (union-merge
  with waves 45–49 pins on the same path).
- Biome clean on touched files; bun-build syntax ok.
- Manual: Source Control → New branch → clear the name, Enter and
  Create & checkout (explained, focus), type a name (clears),
  create. Database → rename a table → clear, Rename (explained),
  type, rename. Video → Playlists → Add empty (explained), type a
  name, Add.
