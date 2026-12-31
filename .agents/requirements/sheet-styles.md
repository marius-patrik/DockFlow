# Sheet requirements — Home Styles (cell styles + table styles) <!-- req:sheet-styles-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-styles-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Home > Styles). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-styles-0003 -->

- Cell Styles gallery: the Excel built-in set grouped by category <!-- req:sheet-styles-0004 -->
  (Good/Bad/Neutral, Data and Model — Input/Output/Calculation/Check
  Cell/Linked Cell, Titles and Headings, Themed Cell Styles accents
  with 20/40/60% tints, Number Format — Currency/Comma/Percent,
  Hyperlink/Followed Hyperlink, Normal), applied to a range through
  the slice-11 formatting engine.
- Apply / modify / duplicate / delete cell styles: custom styles and <!-- req:sheet-styles-0005 -->
  built-in overrides live on the workbook (`cellStyles`); modifying a
  built-in stores an override, deleting the override restores the
  built-in, deleting a pure built-in is refused (Excel behaviour).
- New cell style from selection: captures the top-left cell's resolved <!-- req:sheet-styles-0006 -->
  style (font, fill, border edges, alignment, number format,
  protection locked/hidden flags) into a named style.
- Merge styles from another workbook: imports the source workbook's <!-- req:sheet-styles-0007 -->
  custom styles + overrides, with overwrite or skip on name conflict,
  reporting added / overwritten / skipped.
- Conditional Formatting entry point already exists (Names & rules <!-- req:sheet-styles-0008 -->
  section, slice 3) — box checked here.
- Format as Table gallery: Table Style Light 1–21 / Medium 1–28 / <!-- req:sheet-styles-0009 -->
  Dark 1–11 generated from the accent palette, applied as banded
  formatting over a range with Excel table-style options (header row,
  total row, banded rows, banded columns, first column, last column,
  filter buttons via AutoFilter on the header row).
- Custom table styles: create / modify / delete definitions on the <!-- req:sheet-styles-0010 -->
  workbook (`tableStyles`: header/band/total colours + header text
  colour), applied by name with the same options.

Open in the parity checklist ([sheet.md](sheet.md)): PivotTable / slicer / <!-- req:sheet-styles-0011 -->
timeline / chart style galleries (need those object models first);
table style bound to a real Table object with structured references
(Insert > Tables slice — formatting + options land here); named-style
round-trip in xlsx (ExcelJS writes cell formatting, not the named
style table; applied formatting round-trips).

## Contract <!-- req:sheet-styles-0012 -->

Pure engine `plugins/sheet/functions/sheet-styles.ts` over `SheetWorkbook` <!-- req:sheet-styles-0013 -->
(server-side processing rule). A cell style definition is
`{ name, category?, patch, protection? }` where `patch` is the
slice-11 `SheetFormatPatch`; a table style definition is
`{ name, headerFill, headerColor, bandFill, totalFill? }`.

<!-- req:sheet-styles-0014 -->

```ts
cellStyleCatalogue(workbook?): { styles: {name, category, builtin, patch}[] }
applyCellStyle(workbook, { sheetName?, range, styleName })
upsertCellStyle(workbook, { name, patch?, protection?, fromRange?, sheetName? })
duplicateCellStyle(workbook, { styleName, newName? })
deleteCellStyle(workbook, { styleName })
mergeCellStyles(workbook, { source, overwrite? })
tableStyleCatalogue(workbook?): { styles: {id, name, kind, ...colours}[] }
applyTableStyle(workbook, { sheetName?, range, styleId, options? })
upsertTableStyle(workbook, { name, headerFill, headerColor, bandFill, totalFill? })
deleteTableStyle(workbook, { name })
```

Procedures (auto-MCP): `sheet.cellStyles`, `sheet.applyCellStyle`, <!-- req:sheet-styles-0015 -->
`sheet.upsertCellStyle`, `sheet.duplicateCellStyle`,
`sheet.deleteCellStyle`, `sheet.mergeCellStyles`,
`sheet.tableStyles`, `sheet.applyTableStyle`,
`sheet.upsertTableStyle`, `sheet.deleteTableStyle`.
Panel: **Styles** sidebar section (range, cell-style gallery grouped
by category, new-from-selection, duplicate/delete, merge-styles JSON
import, table-style gallery + options, custom table style editor).
EN/CS/SK `sheet.styles.*`.

Workbook-level extras Univer does not know (`cellStyles`, <!-- req:sheet-styles-0016 -->
`tableStyles`, plus the pre-existing properties / customProperties /
customLists / final) are preserved across panel snapshots via an
extras ref in `SheetPanel`, so styles survive grid edits and saves.

## Verification <!-- req:sheet-styles-0017 -->

Unit tests `.dev/tests/unit/sheet-styles.test.ts` (catalogue completeness, <!-- req:sheet-styles-0018 -->
apply built-in/custom/Normal, modify-override + delete-restore,
duplicate naming, new-from-selection capture, merge overwrite/skip,
table gallery counts, banded/header/total/first-column application,
filter buttons, custom table style lifecycle);
`.dev/scripts/sheet-smoke.ts` slice-12 checks; i18n parity.
