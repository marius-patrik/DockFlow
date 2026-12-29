# UX phase 48 — form-error adoption wave 6 (PDF split / release tag / CAD branch)

Contract for the §18 Forms P0 remainder in `.agents/notes/requirements/ux.md`
("Remaining: the long tail of smaller forms"), after phase 30 built
the shared `FormErrorSummary`/`RequiredMark` + `packages/client/src/lib/form-errors/`
engine and phases 31/45/46/47 adopted it elsewhere. This wave
touches none of those files.

## Problem

Three everyday small forms still fail silently:

- PDF split (`document/PdfTools.tsx`): the page-range field is
  placeholder-only (§18: placeholder is an example, never the only
  label) and Split is disabled while blank, unexplained.
- Repository release dialog (`github/releases.tsx`): the tag label
  is unassociated text, no required marker, and both Generate notes
  and Publish/Save are disabled while the tag is blank.
- CAD create branch (`cad/VersionsSection.tsx`): the branch-name
  field is placeholder-only and Create branch is disabled while
  blank.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` wired to an
  inline error that appears after a failed submit attempt,
  `FormErrorSummary` above the form, failed submit focuses the
  invalid field (`focusFormField`), and submit buttons are no
  longer disabled for invalid input (only while busy/pending, or
  when no PDF is loaded) so an empty submit explains itself.
  Typing a valid value clears its error live (errors derive from
  current values once submitted). Submitted state resets on
  success/close/reopen.
- PDF split: field id `pdf-split-range`, label reuses
  `document.splitPlaceholder`'s field meaning via new
  `document.splitPages` key EN/CS/SK, blank explains itself with
  the shared `formFieldRequired`.
- Release tag: field id `repository-release-tag`, label reuses
  `repository.releases.tag`, same required message; Generate
  notes and Publish/Save both validate the tag first.
- CAD branch: field id `cad-branch-name`, label reuses
  `cadVersions.branchName`, same required message.
- No new dependencies, settings or profile special cases.
  Client-only; hard-reload to see it.

## Verification

- Wiring pins for the three forms in
  `.dev/tests/unit/form-adoption.test.ts`; i18n parity for the new key.
- Biome clean on touched files; bun-build syntax ok.
- Manual: Document → PDF tools → Split with empty range
  (summary + inline error, focus in field), type `1-3` (error
  clears), split. Repository → Releases → New release → Publish
  with empty tag (explained), type a tag, publish. CAD →
  Versions → Create branch with empty name (explained), type a
  name, create.
