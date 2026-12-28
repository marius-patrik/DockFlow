# Sheet — Home Styles: cell styles core

Status: implemented 2026-12-28 (branch `agent/annie-sheet-cell-styles`,
off `dev` 1e8bb59c). Parity: `docs/parity/sheet.md` Home > Styles,
4 boxes. Builds on slice 11 (`docs/plans/sheet-format.md`). No new
dependencies (ExcelJS + JSZip already present), no profile special
cases.

## Scope

- Built-in cell-style catalogue: Normal, Good, Bad, Neutral, Input,
  Calculation, Check Cell, Linked Cell, Heading 1–4, Title, Total,
  Accent1–6 with 20%/40%/60% variants, plus Comma, Currency, Percent
  and their [0] variants, Warning Text, Note, Explanatory Text,
  Hyperlink, Followed Hyperlink.
- Apply a style to a range; modify a style (re-applies to every
  assigned cell); duplicate under a new unique name; delete a style
  (cells keep their direct formatting, Excel behaviour). Normal
  cannot be deleted or renamed.
- New cell style from selection: captures font, fill, border, number
  format, alignment and protection flags from the anchor cell.
  Protection is stored on the style definition (`locked`/`hidden`);
  enforcement belongs to the Protection section.
- Merge styles from another workbook with an explicit conflict
  policy: `skip` (default), `overwrite`, or `rename`; per-style
  outcome reported. No silent overwrite.
- Sidebar gallery section with preview swatches rendered from the
  catalogue data (display formatting only), range input, density
  toggle (compact/comfortable, persisted locally), duplicate/delete/
  new-from-selection/merge controls. EN/CS/SK `sheet.styles.*`.

Out of scope (stay open in parity, noted there): Format as Table and
custom table styles (no Table model), PivotTable styles (no pivot
model), slicer/timeline/chart styles, the Conditional Formatting
entry point box (owned by the CF section), the Themes & Styles
system section.

## Contract

Model (`src/lib/sheet-model.ts`, additive; defaults keep old
snapshots valid):

```ts
cellStyles: SheetCellStyle[]              // max 512, workbook-level
cellStyleAssignments: Record<sheetId, Record<"row,col", styleName>>
deletedBuiltInCellStyles: string[]        // built-ins deleted from gallery
SheetCellStyle = { name, builtIn?, format: SheetCellStyleFormat,
                   protection?: { locked?, hidden? } }
```

`SheetCellStyleFormat` is the serialisable subset of slice 11's
`SheetFormatPatch` (no deltas, no clearFormats). Built-ins live as
data in `src/lib/sheet-cell-style-catalogue.ts` and materialise into
`cellStyles` on first modify/duplicate/apply so every operation
works uniformly. Assignments are workbook-level (precedent:
`customLists`, `definedNames`) because Univer owns the cell snapshot
shape; the panel preserves workbook-level fields across Univer
save/load in a sidecar ref.

Pure engine `src/lib/sheet-cell-styles.ts` over `SheetWorkbook`
(server-side processing rule: procedures run it, panel renders):

```ts
cellStyleCatalogue(workbook?): { styles: (SheetCellStyle & { assigned: number })[] }
applyCellStyle(workbook, { sheetName?, range, styleName }): { workbook, applied }
upsertCellStyle(workbook, { name, format?, protection?, sourceName? }):
  { workbook, style, reapplied }   // create / modify / duplicate
deleteCellStyle(workbook, { name }): { workbook, unassigned }
cellStyleFromSelection(workbook, { sheetName?, range, name, protection? }):
  { workbook, style }
mergeCellStyles(workbook, { source, onConflict? }):
  { workbook, outcomes: { name, action, finalName? }[] }
```

Apply materialises the style's format onto target cells through
slice 11 `applyCellFormat` (direct formatting in `s`) and records
the assignment. Modify re-materialises onto all assigned cells.
Style names are unique case-insensitively, trimmed, 1–255 chars, no
leading/trailing spaces in storage.

Procedures (`src/server/sheet-cell-style-procedures.ts`, spread into
the sheet router, auto-MCP): `sheet.cellStyleCatalogue`,
`sheet.applyCellStyle`, `sheet.upsertCellStyle`,
`sheet.deleteCellStyle`, `sheet.cellStyleFromSelection`,
`sheet.mergeCellStyles`.

## xlsx round-trip

Applied appearance round-trips as direct formatting (slice 11).
Named-style definitions and cell→style linkage round-trip through
OOXML `xl/styles.xml`: export (`injectCellStylesIntoXlsx`) appends
fonts/fills/borders/numFmts for each definition, writes
`cellStyleXfs` + `cellStyles`, and points assigned cells' `cellXfs`
entries at their style via `xfId` (cloned entries, direct formatting
unchanged). Import (`parseCellStylesFromXlsx`) reads definitions
back into `cellStyles` and rebuilds assignments from the
cell → `cellXfs.xfId` → `cellStyles` chain. Styles export as named
styles without `builtinId`; Excel lists them in the Cell Styles
gallery by name.

## Verification

Unit tests `tests/unit/sheet-cell-styles.test.ts` (catalogue
completeness, apply/modify/delete/duplicate semantics, Normal
guards, from-selection capture, merge conflict policies, invalid
names, model defaults). `scripts/sheet-smoke.ts` cell-styles checks
incl. xlsx definition + assignment round-trip. i18n parity EN/CS/SK.
Live-view check by Patrik still required before calling the gallery
accepted.
