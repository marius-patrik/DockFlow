# UX phase 49 — form-error adoption wave 7 (brush asset / attribute / add-in manifest)

Contract for the §18 Forms P0 remainder in `.agents/notes/requirements/ux.md`
("Remaining: the long tail of smaller forms"), after phases 30/31
built/adopted the shared engine and waves 45–48 covered
chat/GitHub, Keychain/Document, Database/Music and CAD
versions/PDF/releases. This wave touches none of those files.

## Problem

- 3D brush asset shelf (`blender/BrushAssetShelf.tsx`): the save
  name is placeholder-only and Save is disabled while blank.
- 3D point-cloud attributes (`blender/PointCloudProperties.tsx`):
  "New attribute" is labelled, but Add attribute is disabled while
  blank with no explanation; a duplicate attribute name is not
  explained either.
- CAD add-in manifest (`cad/CustomisationSection.tsx`): the
  manifest textarea is aria-label-only and Register add-in is
  disabled while blank; parse errors go to a notice, not the field.

## Contract

- Each form: visible label + `RequiredMark`, `aria-required`,
  `aria-invalid` + `aria-describedby` to an inline error after a
  failed submit, `FormErrorSummary`, failed submit focuses the
  field (`focusFormField`), submit no longer disabled for invalid
  input, typing a valid value clears the error live (errors derive
  from current values once submitted), submitted state resets on
  success. Shared `formFieldRequired` message (EN/CS/SK); panel
  labels stay in the panels' existing language.
- Brush asset: field id `blender-brush-asset-name`, visible
  "Brush name" label, placeholder kept as example.
- Attribute: existing `useId` field id, duplicate name (against
  `pointCloud.attributes`) is a form error with a plain message
  naming the clash.
- Manifest: field id `cad-addin-manifest`, visible
  "Add-in manifest JSON" label; server parse errors become the
  field error (summary + inline + focus) instead of only a notice,
  and clear when the manifest text changes.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Wiring pins in `.dev/tests/unit/form-adoption.test.ts` (union-merge
  with waves 45–48 pins on the same path).
- Biome clean on touched files; bun-build syntax ok.
- Manual: 3D Model → brush shelf → Save empty (explained, focus),
  type name (clears), save. Point cloud → Add attribute empty
  (explained), existing name (duplicate explained), new name
  (adds). CAD → Customisation → Register add-in empty
  (explained), invalid JSON (field error), valid manifest
  (registers).
