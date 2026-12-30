# Sheet requirements — Find & Replace, Go To, Go To Special

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [sheet.md](sheet.md)
(Home > Editing). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope

- Find (Ctrl+F equivalent): find all over values or formulas, match case,
  match entire cell contents, within workbook or one sheet, search by
  rows or columns ordering, Excel wildcards (`*`, `?`, `~*`/`~?`/`~~`
  escapes). Results carry sheet, A1 ref, row/column, matched text and
  whether the cell is a formula. (Comments and format search: the model
  carries no comments yet; format search stays open, annotated.)
- Replace (Ctrl+H equivalent): replace all or one named cell, in values
  or formulas, same match options; numeric cells stay numeric when the
  result parses as a number, boolean text stays boolean; returns the
  updated workbook plus replacement count. Format replacement stays open.
- Go To (Ctrl+G/F5 equivalent): resolve an A1 reference, a range,
  `Sheet!A1:B2` (quoted sheet names included) or a defined name to a
  concrete sheet + range.
- Go To Special: constants / formulas (each filterable by
  number/text/logical/error), blanks inside the used range, last cell,
  current region around a reference, row differences, column
  differences, precedents, dependents, cells covered by conditional
  formats, cells covered by data validation. (Comments/objects/visible
  cells only: no such model surface yet, annotated.)

## Contract

Pure engine `packages/client/src/lib/sheet-find-replace.ts` over `SheetWorkbook`
(server-side processing rule: procedures run it; the panel only renders
results and applies the returned workbook):

```ts
findInWorkbook(workbook, {
  query, matchCase?, entireCell?, lookIn?: 'values'|'formulas',
  sheetName?, searchBy?: 'rows'|'columns', limit?,
}): SheetFindHit[]            // { sheet, ref, row, column, text, formula }
replaceInWorkbook(workbook, { query, replacement, ...options, onlyRef? }):
  { workbook, replaced }
resolveGoTo(workbook, target): { sheet, range, ref } | null
goToSpecial(workbook, { kind, sheetName?, ref?, types? }):
  { sheet, refs, range? }
```

Procedures (auto-MCP): `sheet.find`, `sheet.replace`, `sheet.goTo`,
`sheet.goToSpecial`. Panel: **Find & replace** sidebar section
(query/replacement, match-case/entire-cell/look-in options, Find all,
Replace all, Go to, Go to special kind picker, result list).
EN/CS/SK `sheet.find.*`.

## Verification

Unit tests `.dev/tests/unit/sheet-find-replace.test.ts` (wildcards, case,
entire-cell, formulas vs values, row/column order, replace coercion,
go-to name/sheet/range, special kinds incl. precedents/dependents and
row/column differences); `.dev/scripts/sheet-smoke.ts` slice-7 checks;
i18n parity.
