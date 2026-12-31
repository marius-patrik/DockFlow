# Sheet requirements — Home Styles: cell styles core <!-- req:sheet-cell-styles-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-cell-styles-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Home > Styles). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-cell-styles-0003 -->

- Built-in cell-style catalogue: Normal, Good, Bad, Neutral, Input, <!-- req:sheet-cell-styles-0004 -->
  Calculation, Check Cell, Linked Cell, Heading 1–4, Title, Total,
  Accent1–6 with 20%/40%/60% variants, plus Comma, Currency, Percent
  and their [0] variants, Warning Text, Note, Explanatory Text,
  Hyperlink, Followed Hyperlink.
- Apply a style to a range; modify a style (re-applies to every <!-- req:sheet-cell-styles-0005 -->
  assigned cell); duplicate under a new unique name; delete a style
  (cells keep their direct formatting, Excel behaviour). Normal
  cannot be deleted or renamed.
- New cell style from selection: captures font, fill, border, number <!-- req:sheet-cell-styles-0006 -->
  format, alignment and protection flags from the anchor cell.
  Protection is stored on the style definition (`locked`/`hidden`);
  enforcement belongs to the Protection section.
- Merge styles from another workbook with an explicit conflict <!-- req:sheet-cell-styles-0007 -->
  policy: `skip` (default), `overwrite`, or `rename`; per-style
  outcome reported. No silent overwrite.
- Sidebar gallery section with preview swatches rendered from the <!-- req:sheet-cell-styles-0008 -->
  catalogue data (display formatting only), range input, density
  toggle (compact/comfortable, persisted locally), duplicate/delete/
  new-from-selection/merge controls. EN/CS/SK `sheet.styles.*`.

Open in the parity checklist ([sheet.md](sheet.md)): Format as Table and <!-- req:sheet-cell-styles-0009 -->
custom table styles (no Table model), PivotTable styles (no pivot
model), slicer/timeline/chart styles, the Conditional Formatting
entry point box (owned by the CF section), the Themes & Styles
system section.

## Contract <!-- req:sheet-cell-styles-0010 -->

Model (`plugins/sheet/functions/sheet-model.ts`, additive; defaults keep old <!-- req:sheet-cell-styles-0011 -->
snapshots valid):

<!-- req:sheet-cell-styles-0012 -->

```ts
cellStyles: SheetCellStyle[]              // max 512, workbook-level
cellStyleAssignments: Record<sheetId, Record<"row,col", styleName>>
deletedBuiltInCellStyles: string[]        // built-ins deleted from gallery
SheetCellStyle = { name, builtIn?, format: SheetCellStyleFormat,
                   protection?: { locked?, hidden? } }
```

`SheetCellStyleFormat` is the serialisable subset of slice 11's <!-- req:sheet-cell-styles-0013 -->
`SheetFormatPatch` (no deltas, no clearFormats). Built-ins live as
data in `plugins/sheet/functions/sheet-cell-style-catalogue.ts` and materialise into
`cellStyles` on first modify/duplicate/apply so every operation
works uniformly. Assignments are workbook-level (precedent:
`customLists`, `definedNames`) because Univer owns the cell snapshot
shape; the panel preserves workbook-level fields across Univer
save/load in a sidecar ref.

Pure engine `plugins/sheet/functions/sheet-cell-styles.ts` over `SheetWorkbook` <!-- req:sheet-cell-styles-0014 -->
(server-side processing rule: procedures run it, panel renders):

<!-- req:sheet-cell-styles-0015 -->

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

Apply materialises the style's format onto target cells through <!-- req:sheet-cell-styles-0016 -->
slice 11 `applyCellFormat` (direct formatting in `s`) and records
the assignment. Modify re-materialises onto all assigned cells.
Style names are unique case-insensitively, trimmed, 1–255 chars, no
leading/trailing spaces in storage.

Procedures (`packages/server/src/sheet-cell-style-procedures.ts`, spread into <!-- req:sheet-cell-styles-0017 -->
the sheet router, auto-MCP): `sheet.cellStyleCatalogue`,
`sheet.applyCellStyle`, `sheet.upsertCellStyle`,
`sheet.deleteCellStyle`, `sheet.cellStyleFromSelection`,
`sheet.mergeCellStyles`.

## xlsx round-trip <!-- req:sheet-cell-styles-0018 -->

Applied appearance round-trips as direct formatting (slice 11). <!-- req:sheet-cell-styles-0019 -->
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

## Verification <!-- req:sheet-cell-styles-0020 -->

Unit tests `.dev/tests/unit/sheet-cell-styles.test.ts` (catalogue <!-- req:sheet-cell-styles-0021 -->
completeness, apply/modify/delete/duplicate semantics, Normal
guards, from-selection capture, merge conflict policies, invalid
names, model defaults). `.dev/scripts/sheet-smoke.ts` cell-styles checks
incl. xlsx definition + assignment round-trip. i18n parity EN/CS/SK.
Live-view check by the maintainer still required before calling the gallery
accepted.
