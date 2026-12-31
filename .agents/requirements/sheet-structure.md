# Sheet requirements — Cells structural operations <!-- req:sheet-structure-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-structure-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Home > Cells). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Contract <!-- req:sheet-structure-0003 -->

Pure engine `plugins/sheet/functions/sheet-structure.ts` over `SheetWorkbook` <!-- req:sheet-structure-0004 -->
(server-side processing rule: procedures run it; the panel renders
controls and applies the returned workbook). No new dependencies, no
profile special cases.

<!-- req:sheet-structure-0005 -->

```ts
insertCells(workbook, { sheetName?, range, shift: 'right'|'down' })
deleteCells(workbook, { sheetName?, range, shift: 'left'|'up' })
insertRows(workbook, { sheetName?, range })    // range like "2:3"
deleteRows(workbook, { sheetName?, range })
insertColumns(workbook, { sheetName?, range }) // range like "B:C"
deleteColumns(workbook, { sheetName?, range })
clearRange(workbook, { sheetName?, range,
  mode: 'all'|'formats'|'contents' })
setRowHeight(workbook, { sheetName?, range, height? })   // omit = AutoFit
setColumnWidth(workbook, { sheetName?, range, width? })  // omit = AutoFit
setHidden(workbook, { sheetName?, range, axis: 'rows'|'columns', hidden })
insertSheet(workbook, { name?, position?: 'before'|'after', sheetName? })
deleteSheet(workbook, { sheetName })
renameSheet(workbook, { sheetName, newName })
moveSheet(workbook, { sheetName, toIndex })
copySheet(workbook, { sheetName, newName? })
setSheetTabColor(workbook, { sheetName, color? })  // omit = clear
setSheetHidden(workbook, { sheetName, state: 'visible'|'hidden'|'veryHidden' })
```

Each returns `{ workbook, ... }` with a small report (shifted/deleted <!-- req:sheet-structure-0006 -->
counts, new sheet name/id where relevant).

## Reference rewriting (Excel semantics) <!-- req:sheet-structure-0007 -->

Structural edits rewrite every reference that points at the edited <!-- req:sheet-structure-0008 -->
sheet: formulas on all sheets (explicit `Sheet!A1` / `'My Sheet'!A1`
prefixes, plus unqualified references on the edited sheet itself),
defined-name `refersTo`, conditional-format / data-validation /
AutoFilter ranges, merges and freeze panes on the edited sheet.

- Insert rows/columns: a reference starting at or after the insertion <!-- req:sheet-structure-0009 -->
  point shifts; a range straddling the point expands; inserting at a
  range's first row/column shifts the whole range (no expansion).
- Delete rows/columns: references inside the deleted band become <!-- req:sheet-structure-0010 -->
  `#REF!`; ranges shrink; a fully deleted range becomes `#REF!`;
  references after the band shift back.
- Insert/delete cells (shift right/down/left/up): only references in <!-- req:sheet-structure-0011 -->
  the affected band (the range's rows for horizontal shifts, its
  columns for vertical shifts) move, by the range's width/height.
- Whole-column (`A:A`) and whole-row (`2:2`) references adjust on <!-- req:sheet-structure-0012 -->
  their own axis only. `$` anchors do not hold against structural
  edits (Excel moves anchored references too). Quoted strings and
  function names are never rewritten.
- Rename sheet rewrites prefixes everywhere; delete sheet turns <!-- req:sheet-structure-0013 -->
  references to it into `#REF!` and drops its scoped defined names;
  copy sheet points the copy's self-references at the copy.

## Guards <!-- req:sheet-structure-0014 -->

- Excel limits: 1,048,576 rows, 16,384 columns; inserts that would <!-- req:sheet-structure-0015 -->
  push content past the limit are refused.
- Sheet names: 1–31 chars, none of `\ / ? * [ ] :`, unique <!-- req:sheet-structure-0016 -->
  case-insensitively, not `History`.
- The last sheet cannot be deleted; the last visible sheet cannot be <!-- req:sheet-structure-0017 -->
  hidden. Very-hidden is `hidden: 2`, hidden is `hidden: 1`
  (Univer/Excel convention already in the model).
- Row height / column width clamp to Excel ranges; AutoFit estimates <!-- req:sheet-structure-0018 -->
  from cell display text (longest line, wrapped line count).

## Procedures + panel <!-- req:sheet-structure-0019 -->

Procedures (auto-MCP): `sheet.insertCells`, `sheet.deleteCells`, <!-- req:sheet-structure-0020 -->
`sheet.insertRows`, `sheet.deleteRows`, `sheet.insertColumns`,
`sheet.deleteColumns`, `sheet.clearRange`, `sheet.rowHeight`,
`sheet.columnWidth`, `sheet.setHidden`, `sheet.insertSheet`,
`sheet.deleteSheet`, `sheet.renameSheet`, `sheet.moveSheet`,
`sheet.copySheet`, `sheet.sheetTabColor`, `sheet.sheetHidden`.
Panel: **Cells & sheets** sidebar section (range input, shift/clear
selects, insert/delete/clear buttons, height/width + AutoFit,
hide/show, sheet name inputs + insert/delete/rename/move/copy,
tab colour, visibility). EN/CS/SK `sheet.structure.*`.

## Verification <!-- req:sheet-structure-0021 -->

Unit tests `.dev/tests/unit/sheet-structure.test.ts` (insert/delete <!-- req:sheet-structure-0022 -->
rows/columns/cells with formula, defined-name, merge, CF/DV and
AutoFilter rewriting; `#REF!` cases; clear modes; AutoFit; hide;
sheet insert/delete/rename/move/copy/tab-colour/visibility guards);
`.dev/scripts/sheet-smoke.ts` slice-10 checks; i18n parity.
