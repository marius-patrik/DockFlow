# UX phase 62 — form-error adoption wave 20 (schematic hierarchy)

Contract for the §18 Forms TODO remainder in
`.agents/notes/UX-IMPROVEMENTS.md`. Claim-checked 2026-12-28:
`VideoNetworkSection.tsx` (6), `image/CollaborationSection.tsx`
(5, wave 15), `github/settings.tsx` (4, wave 16),
`document/DocumentSymbolsBar.tsx` (4, wave 17),
`music/music-playlist-io-view.tsx` (3, wave 18) and
`document/DocumentEditingBar.tsx` (3, wave 19) are claimed;
next unclaimed file is `kicad/SchematicHierarchySection.tsx` (3
silent-disabled submits, untouched by every open `agent/*` branch).

## Problem

Add sheet, Sheet from selection and Add pin sat silently disabled
while their inputs were blank (Sheet from selection also while no
symbols were selected), with placeholder/aria-label-only inputs and
no explanation. Enter did nothing.

## Contract

- Visible associated labels + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` to an inline error after a
  failed submit, `FormErrorSummary`, failed submit focuses the
  field (`focusFormField`), submit never disabled for blank input,
  typing a valid value clears the error live, shared
  `formFieldRequired`. Empty symbol selection explains via
  `kicadSheetSelectSymbolsFirst` (EN/CS/SK).
- Field ids: `kicad-sheet-name`, `kicad-sheet-pin-name`. Enter and
  each button share one submit path per form.
- Validation is the pure `schematicHierarchyFormErrors` in
  `src/lib/kicad/`, unit-tested for the errors each form produces
  and the valid values that clear them.
- Silent-disabled count in this file: 3 → 0.
- No new dependencies or profile special cases. Client-only;
  hard-reload to see it.

## Verification

- `bun run preflight`; schematic-hierarchy-form-errors and
  form-errors unit tests.
- Manual: PCB schematic → Hierarchy → Add sheet empty (explained,
  focus) → type `Power` → adds; Sheet from selection with no
  symbols selected (explained) → select symbols, Enter creates;
  Add pin empty (explained, focus) → type `VCC`, Enter adds.
