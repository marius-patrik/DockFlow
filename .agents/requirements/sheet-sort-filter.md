# Sheet requirements — Sort & Filter, Data Tools core <!-- req:sheet-sort-filter-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-sort-filter-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Data > Sort & Filter + Data Tools). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-sort-filter-0003 -->

- Sort A→Z / Z→A and Custom Sort: multiple levels, sort by values / <!-- req:sheet-sort-filter-0004 -->
  cell colour / font colour, custom order lists (weekdays, months,
  user lists), case-sensitive option, has-headers, left-to-right
  orientation. Excel value ordering: numbers, then text, then logical
  FALSE < TRUE, errors last; blanks always last in both directions.
  Whole rows (or columns) inside the range move together; cell styles
  travel with their cells.
- AutoFilter: toggle over a range, per-column criteria (value list, <!-- req:sheet-sort-filter-0005 -->
  text contains/begins/ends/equals, number comparisons/between/top-10/
  above-below average, blanks/non-blanks, cell colour), distinct
  value list for the dropdown, clear per column / all, reapply.
  Filter state persists on the worksheet model (`autoFilter`); filtered
  rows hide via `rowData.hd`. SUBTOTAL/AGGREGATE hidden-row handling
  stays open (annotated).
- Advanced Filter: list range + criteria range (header match, rows <!-- req:sheet-sort-filter-0006 -->
  OR, columns AND, comparison operators, wildcards), in-place hide or
  copy to a destination, unique records only.
- Data Tools: Remove Duplicates (column selection, has-headers, <!-- req:sheet-sort-filter-0007 -->
  removed count, rows compacted) and Text to Columns (delimited with
  comma/semicolon/tab/space/other + text qualifier, or fixed width;
  destination cell; per-column general/text/skip formats).

## Contract <!-- req:sheet-sort-filter-0008 -->

Pure engine `plugins/sheet/functions/sheet-sort-filter.ts` over `SheetWorkbook` <!-- req:sheet-sort-filter-0009 -->
(server-side processing rule: procedures run it; the panel renders
options and applies the returned workbook):

<!-- req:sheet-sort-filter-0010 -->

```ts
sortRange(workbook, { sheetName?, range, levels, hasHeaders?,
  caseSensitive?, orientation? }): { workbook, sorted }
setAutoFilter(workbook, { sheetName?, range }): { workbook }
applyFilter(workbook, { sheetName?, column, criteria }):
  { workbook, visible, hidden }
clearFilter(workbook, { sheetName?, column? }): { workbook }
filterValues(workbook, { sheetName?, column }): { values }
advancedFilter(workbook, { sheetName?, listRange, criteriaRange,
  copyTo?, uniqueOnly? }): { workbook, matched }
removeDuplicates(workbook, { sheetName?, range, columns?,
  hasHeaders? }): { workbook, removed, remaining }
textToColumns(workbook, { sheetName?, range, delimiters? | widths?,
  qualifier?, destination?, formats? }): { workbook, rows, columns }
```

Model: `sheetWorksheetSchema.autoFilter` (range + per-column criteria) <!-- req:sheet-sort-filter-0011 -->
and `sheetWorkbookSchema.customLists` (user sort-order lists), both
defaulted so old saves parse unchanged.

Procedures (auto-MCP): `sheet.sort`, `sheet.autoFilter`, <!-- req:sheet-sort-filter-0012 -->
`sheet.applyFilter`, `sheet.clearFilter`, `sheet.filterValues`,
`sheet.advancedFilter`, `sheet.removeDuplicates`,
`sheet.textToColumns`. Panel: **Sort & filter** sidebar section
(range, sort column/order/headers, filter column + contains value,
clear, remove duplicates, text-to-columns delimiter). EN/CS/SK
`sheet.data.*`.

## Verification <!-- req:sheet-sort-filter-0013 -->

Unit tests `.dev/tests/unit/sheet-sort-filter.test.ts` (Excel ordering, <!-- req:sheet-sort-filter-0014 -->
blanks last, multi-level, custom list, colour sort, headers,
left-to-right, filter criteria kinds + hidden rows + clear, advanced
filter OR/unique/copy-to, duplicates, text-to-columns delimited/
fixed/qualifier/formats); `.dev/scripts/sheet-smoke.ts` slice-8 checks;
i18n parity.
