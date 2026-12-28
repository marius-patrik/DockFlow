# Sheet slice 15 — Home Styles: cell styles core

Status: implemented 2026-12-28. Parity: `docs/parity/sheet.md` Home >
Styles (cell styles gallery, apply/modify/duplicate/delete, new style
from selection, merge styles from another workbook). Builds on slice
11 (`docs/plans/sheet-format.md`). No new dependencies, no profile
special cases. Slice number assumes slice 14 is Sort & Filter / Data
Tools / Charts; renumber on integration if 12–14 land differently.

## Scope

- Built-in gallery: Normal; Good/Bad/Neutral; Data and Model (Input,
  Calculation, Check Cell, Linked Cell, Explanatory Text, Note,
  Output, Warning Text); Titles and Headings (Heading 1–4, Title,
  Total); Number Format (Currency, Percent, Comma); Themed Cell
  Styles (Accent1–6 plus 20%/40%/60% tints). Gallery renders a live
  preview swatch per style from its definition (font, fill, border,
  alignment) in the **Cell styles** sidebar section.
- Apply materialises the style format onto the target range through
  the slice-11 engine and records a workbook-level assignment per
  cell. Applying Normal clears direct formatting first, then applies
  the (possibly modified) Normal definition.
- Modify (create-or-replace definition) re-materialises the new
  format onto every assigned cell. Duplicate copies a definition
  under a uniquified name. Delete removes the definition and its
  assignments; cells keep their direct formatting. Deleting a
  built-in records a tombstone so it leaves the gallery; creating a
  style with that name restores it. Normal is rename- and
  delete-proof, and is modifiable.
- New style from selection captures the anchor cell's font, fill,
  border (edges, line style, colour), number format, alignment
  (horizontal/vertical/wrap/shrink/indent/orientation/text
  direction) and optional protection flags (locked/hidden stored on
  the definition; enforcement belongs to the Protection section).
- Merge styles from another workbook copies that workbook's
  materialised definitions with an explicit conflict policy:
  `skip` (default), `overwrite` (re-materialises onto assigned
  cells), or `rename` (uniquified name). The result reports
  added/skipped/overwritten/renamed per style.
- xlsx round-trip: applied direct formatting round-trips through
  ExcelJS as before; named-style definitions and cell assignments
  round-trip through OOXML `xl/styles.xml`
  (`cellStyleXfs`/`cellStyles`, cell `xfId` linkage) written/read
  with JSZip post-/pre-processing in
  `src/server/sheet-xlsx/cell-styles-xml.ts`.

Open after this slice (annotated in parity): Format as Table /
custom table styles, PivotTable/slicer/timeline/chart styles (their
models land with their sections), Conditional Formatting entry point
flips with the CF section, theme-driven gallery recolouring and
hover preview (Themes & Styles system section).

## Contract

Model (`src/lib/sheet-model.ts`, additive with defaults so older
snapshots stay valid):

```ts
cellStyles: SheetCellStyle[]                 // materialised defs, max 512
deletedBuiltInCellStyles: string[]           // gallery tombstones
cellStyleAssignments: Record<sheetId, Record<"row,col", styleName>>
SheetCellStyle = { name, builtIn?, category?, format: SheetFormatPatch,
                   protection?: { locked?, hidden? } }
```

Assignments live at workbook level because Univer owns the cell
snapshot shape; the Sheet panel preserves the three fields across
Univer save/load (sidecar merge in `SheetPanel.tsx`), so they
survive grid edits, local mirror and server save.

Pure engine `src/lib/sheet-cell-styles.ts` over `SheetWorkbook`
(server-side processing rule: procedures run it; the panel renders
the gallery and applies returned workbooks):

```ts
builtinCellStyles(): SheetCellStyle[]
listCellStyles(workbook): SheetCellStyle[]   // built-ins + customs
applyCellStyle(workbook, { sheetName?, range, styleName })
  : { workbook, applied }
upsertCellStyle(workbook, { name, format, protection?, category? })
  : { workbook, created, reapplied }
duplicateCellStyle(workbook, { sourceName, name? })
  : { workbook, name }
deleteCellStyle(workbook, { name }): { workbook, unassigned }
cellStyleFromSelection(workbook, { sheetName?, range, name, protection? })
  : { workbook, style }
mergeCellStyles(workbook, { sourceWorkbook, onConflict? })
  : { workbook, added, skipped, overwritten, renamed }
```

Style names are unique case-insensitively, trimmed, 1–255 chars,
and reject `[]:*?/\` and control characters. `SheetFormatPatch` is
the slice-11 patch; its zod schema is shared from
`sheet-model.ts` (`sheetFormatPatchSchema`).

Procedures (auto-MCP): `sheet.cellStyleCatalogue` (query, optional
workbook for the merged gallery), `sheet.applyCellStyle`,
`sheet.upsertCellStyle`, `sheet.duplicateCellStyle`,
`sheet.deleteCellStyle`, `sheet.cellStyleFromSelection`,
`sheet.mergeCellStyles`. Panel: **Cell styles** sidebar section
(range, gallery grid, create/modify form, duplicate/delete,
new-from-selection, merge from a saved workbook with conflict
policy). EN/CS/SK `sheet.styles.*`.

## Verification

Unit tests `tests/unit/sheet-cell-styles.test.ts` (catalogue
completeness, apply + assignment, modify re-applies to assigned
cells only, delete keeps direct formatting + tombstone, duplicate
uniquified, Normal delete refused, from-selection capture,
merge skip/overwrite/rename, invalid names, old-snapshot defaults);
`scripts/sheet-smoke.ts` slice-15 checks incl. xlsx named-style
definition + assignment round-trip; i18n parity. Live-view check by
Patrik remains the acceptance gate for the gallery UI.
