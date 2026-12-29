# UX phase 51 — form-error adoption wave 9 (save-as / rename diagram / preset group)

Contract for the §18 Forms P0 remainder in `.agents/notes/UX-IMPROVEMENTS.md`
("Remaining: the long tail of smaller forms"), after phases 30/31
built/adopted the shared engine and waves 45–50 covered
chat/GitHub, Keychain/Document, Database/Music, CAD/PDF/releases,
3D/CAD-customisation and Git/Database/Video. This wave touches none
of those files.

## Problem

- Code untitled Save as (`panels/EditorPanel.tsx`): the path field
  is labelled, but Save is disabled while blank with no explanation,
  and Enter on a blank path silently does nothing.
- Diagram rename (`panels/FlowPanel.tsx`): same shape — labelled
  field, Rename disabled while blank, Enter clicks the disabled
  button and explains nothing.
- Image preset create group (`image/PresetsSection.tsx`): the name
  field is placeholder/aria-label-only and Create group is disabled
  while blank.

## Contract

- Each form: visible associated label + `RequiredMark`,
  `aria-required`, `aria-invalid` + `aria-describedby` to an inline
  error after a failed submit, `FormErrorSummary`, failed submit
  focuses the field (`focusFormField`), submit no longer disabled
  for invalid input (only while its mutation is pending, where one
  exists), typing a valid value clears the error live (errors
  derive from current values once submitted), submitted state
  resets on success/close. Shared `formFieldRequired` message
  (EN/CS/SK); panel labels stay in the panels' existing language.
- Save as: existing field id `untitled-path`; Enter and Save share
  one submit path, so a blank Enter explains itself exactly like a
  blank click.
- Rename diagram: existing field id `diagram-name`; Enter and
  Rename share one submit path (no synthetic click on a disabled
  button); reopening for another diagram starts clean.
- Create group: field id `image-preset-group-name`, visible
  "Group name" label, placeholder kept as example; Enter in the
  field submits like the button.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts` (union-merge
  with waves 45–50 pins on the same path).
- Biome clean on touched files; bun-build syntax ok.
- Manual: Code untitled → Save as → clear the path, Enter and Save
  (explained, focus), type a path (clears), save. Diagram → rename
  → clear, Enter and Rename (explained), type, rename. Image →
  Presets → Create group empty (explained), type a name, create.
