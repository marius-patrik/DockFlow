# Sheet slice 10 — Cells structural operations

Status: built (2026-12-27), merge-pending. Parity: Home → Cells section of
`.agents/notes/requirements/sheet.md` (insert/delete cells, rows, columns, sheets;
clear; row height / column width + AutoFit; hide/unhide; rename,
move/copy sheet; tab colour; reference updating).

## Contract

Pure engine `packages/client/src/lib/sheet-structure.ts` over `SheetWorkbook`
(server-side processing rule: procedures run it; the panel renders
controls and applies the returned workbook). No new dependencies, no
profile special cases.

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

Each returns `{ workbook, ... }` with a small report (shifted/deleted
counts, new sheet name/id where relevant).

## Reference rewriting (Excel semantics)

Structural edits rewrite every reference that points at the edited
sheet: formulas on all sheets (explicit `Sheet!A1` / `'My Sheet'!A1`
prefixes, plus unqualified references on the edited sheet itself),
defined-name `refersTo`, conditional-format / data-validation /
AutoFilter ranges, merges and freeze panes on the edited sheet.

- Insert rows/columns: a reference starting at or after the insertion
  point shifts; a range straddling the point expands; inserting at a
  range's first row/column shifts the whole range (no expansion).
- Delete rows/columns: references inside the deleted band become
  `#REF!`; ranges shrink; a fully deleted range becomes `#REF!`;
  references after the band shift back.
- Insert/delete cells (shift right/down/left/up): only references in
  the affected band (the range's rows for horizontal shifts, its
  columns for vertical shifts) move, by the range's width/height.
- Whole-column (`A:A`) and whole-row (`2:2`) references adjust on
  their own axis only. `$` anchors do not hold against structural
  edits (Excel moves anchored references too). Quoted strings and
  function names are never rewritten.
- Rename sheet rewrites prefixes everywhere; delete sheet turns
  references to it into `#REF!` and drops its scoped defined names;
  copy sheet points the copy's self-references at the copy.

## Guards

- Excel limits: 1,048,576 rows, 16,384 columns; inserts that would
  push content past the limit are refused.
- Sheet names: 1–31 chars, none of `\ / ? * [ ] :`, unique
  case-insensitively, not `History`.
- The last sheet cannot be deleted; the last visible sheet cannot be
  hidden. Very-hidden is `hidden: 2`, hidden is `hidden: 1`
  (Univer/Excel convention already in the model).
- Row height / column width clamp to Excel ranges; AutoFit estimates
  from cell display text (longest line, wrapped line count).

## Procedures + panel

Procedures (auto-MCP): `sheet.insertCells`, `sheet.deleteCells`,
`sheet.insertRows`, `sheet.deleteRows`, `sheet.insertColumns`,
`sheet.deleteColumns`, `sheet.clearRange`, `sheet.rowHeight`,
`sheet.columnWidth`, `sheet.setHidden`, `sheet.insertSheet`,
`sheet.deleteSheet`, `sheet.renameSheet`, `sheet.moveSheet`,
`sheet.copySheet`, `sheet.sheetTabColor`, `sheet.sheetHidden`.
Panel: **Cells & sheets** sidebar section (range input, shift/clear
selects, insert/delete/clear buttons, height/width + AutoFit,
hide/show, sheet name inputs + insert/delete/rename/move/copy,
tab colour, visibility). EN/CS/SK `sheet.structure.*`.

## Verification

Unit tests `.dev/tests/unit/sheet-structure.test.ts` (insert/delete
rows/columns/cells with formula, defined-name, merge, CF/DV and
AutoFilter rewriting; `#REF!` cases; clear modes; AutoFit; hide;
sheet insert/delete/rename/move/copy/tab-colour/visibility guards);
`.dev/scripts/sheet-smoke.ts` slice-10 checks; i18n parity.
