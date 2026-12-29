# UX phase 52 — form-error adoption wave 10 (PCB variant/field, 3D group import)

Contract for the §18 Forms P0 remainder in `.agents/notes/UX-IMPROVEMENTS.md`
("Remaining: the long tail of smaller forms"), after phases 30/31
built/adopted the shared engine and waves 45–51 covered
chat/GitHub, Keychain/Document, Database/Music, CAD/PDF/releases,
3D/CAD-customisation, Git/Database/Video and Code/Diagram/Image.
This wave touches none of those files (verified against every
unmerged branch's diff).

## Problem

- PCB add assembly variant (`kicad/FieldsPanel.tsx`): the name
  field is placeholder/aria-label-only, Add variant is disabled
  while blank with no explanation, and a duplicate variant name
  silently creates a second variant with the same name.
- PCB add field column (same file): same shape — placeholder-only
  name, disabled while blank, and an already-existing column name
  is not explained.
- 3D import node group JSON (`blender/NodeGroupProperties.tsx`):
  the textarea is labelled, but Append/Link are disabled while
  blank; invalid JSON shows a bare paragraph with no field
  association, summary or focus.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an inline
  error after a failed submit, `FormErrorSummary`, failed submit
  focuses the field (`focusFormField`), submit no longer disabled
  for invalid input, typing a valid value clears the error live
  (errors derive from current values once submitted), submitted
  state resets on success. Shared `formFieldRequired` message
  (EN/CS/SK); panel labels stay in the panels' existing language.
- Add variant: field id `kicad-variant-name`; Enter and the button
  share one submit path; blank and duplicate (case-insensitive,
  message names the clash) explained, no duplicate created.
- Add field column: field id `kicad-field-name`; Enter and the
  button share one submit path; blank and existing-column
  (case-insensitive) explained.
- Import group JSON: existing `useId` field id kept; Append and
  Link share one submit path; blank explained via the shared
  required message, invalid JSON lands on the field (summary +
  inline + focus) and clears when the text changes; success
  clears the error and submitted state.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts` (union-merge
  with waves 45–51 pins on the same path).
- Biome clean on touched files; bun-build syntax ok.
- Manual: PCB → Fields → Add variant empty / duplicate / new
  (Enter and click); Add field column empty / existing / new.
  3D Model → node groups → Append with empty import (explained),
  invalid JSON (field error, focus), valid group JSON (imports).
