# Sheet requirements — Insert > Tables (bound Table objects) <!-- req:sheet-tables-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-tables-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Insert > Tables). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-tables-0003 -->

- Insert Table from a range with the "my table has headers" choice: <!-- req:sheet-tables-0004 -->
  without headers a header row is inserted above the data with
  `Column1…ColumnN`; with headers, blank/duplicate header cells are
  repaired the Excel way (blank → `ColumnN`, duplicates suffixed).
  Overlap with an existing table is refused; a merged cell inside the
  range is refused. The table gets a workbook-unique name (`Table1`,
  `Table2`, …, skipping defined names) and the chosen table style +
  options are applied as formatting, with AutoFilter on the header
  row when filter buttons are on.
- Table name (rename rewrites structured references in every formula <!-- req:sheet-tables-0005 -->
  in the workbook), resize table (range change re-derives columns,
  re-applies style + filter, keeps totals), convert to range (object
  and filter removed, formatting and values kept).
- Table style options on the bound object: header row, total row, <!-- req:sheet-tables-0006 -->
  banded rows/columns, first/last column emphasis, filter buttons —
  toggling total row inserts/removes the totals row; toggling header
  row shows/hides header formatting (header names stay).
- Total row aggregate per column: none / average / count / countNums <!-- req:sheet-tables-0007 -->
  / max / min / sum / stdDev / var / custom formula / label, written
  as Excel `SUBTOTAL(10x, Table[Column])` structured formulas.
- Structured references in the calc engine: `Table[Column]`, <!-- req:sheet-tables-0008 -->
  `Table[@Column]`, `Table[#All]`, `Table[#Data]`, `Table[#Headers]`,
  `Table[#Totals]`, `Table[[#Data],[Column]]`,
  `Table[[Column1]:[Column2]]`, `[@Column]` inside the table, with
  Excel escaping (`'` prefix for special chars in column names).
  Expansion to A1 happens server-side before parsing, so every
  function/range context works; unknown table/column → `#REF!`.
- Calculated columns: setting a column formula fills every data row <!-- req:sheet-tables-0009 -->
  (structured `[@…]` refs stay literal, expanded per row at calc);
  cells that differ from the column formula are reported as
  exceptions.
- Remove duplicates from a table (by chosen columns or all), rows <!-- req:sheet-tables-0010 -->
  compacted inside the table range, table shrinks, style re-applied.
- xlsx round-trip: tables export via ExcelJS `addTable` (name, ref, <!-- req:sheet-tables-0011 -->
  header/totals rows, style name, per-column totals function/label/
  formula) and import from `getTables()`.

Open in the parity checklist ([sheet.md](sheet.md)): auto-expansion while <!-- req:sheet-tables-0012 -->
typing, insert/delete table rows/columns from context menu,
PivotTable/slicer from table, SharePoint publish, contextual Table
Design ribbon tab (sidebar section is the surface), Ctrl+T/L grid
keybinding (sidebar + MCP procedures are the entry points).

## Contract <!-- req:sheet-tables-0013 -->

Model (`packages/client/src/lib/sheet-model.ts`): each worksheet gains <!-- req:sheet-tables-0014 -->
`tables: SheetTable[]` (default `[]`, old saves stay valid):

<!-- req:sheet-tables-0015 -->

```ts
interface SheetTable {
  id: string; name: string;           // workbook-unique, defined-name rules
  range: SheetRange;                  // includes header + totals rows
  headerRow: boolean; totalRow: boolean;
  styleId: string;                    // slice-12 gallery id / custom:<name>
  options: { bandedRows; bandedColumns; firstColumn; lastColumn; filterButtons };
  columns: { name: string;
             totalFunction?: TotalFunction; totalLabel?: string;
             totalFormula?: string; calculatedFormula?: string }[];
}
```

Pure engine `packages/client/src/lib/sheet-tables.ts` over `SheetWorkbook` <!-- req:sheet-tables-0016 -->
(server-side processing rule), procedures in
`packages/server/src/sheet-tables-procedures.ts` spread into the sheet router
(auto-project as MCP tools), sidebar section
`packages/client/src/components/sheet/sheet-tables-section.tsx`, EN/CS/SK keys under
`sheet.tables.*`.

<!-- req:sheet-tables-0017 -->

```ts
listTables(workbook): { tables: TableInfo[] }
createTable(workbook, { sheetName?, range, hasHeaders?, name?, styleId?, options? })
renameTable(workbook, { tableName, newName })
resizeTable(workbook, { tableName, range })
convertTableToRange(workbook, { tableName })
setTableOptions(workbook, { tableName, styleId?, options? })  // incl. header/total row
setTableTotal(workbook, { tableName, column, totalFunction?, label?, formula? })
setCalculatedColumn(workbook, { tableName, column, formula }) // + exceptions report
removeTableDuplicates(workbook, { tableName, columns? })
expandStructuredReferences(formula, workbook, sheetId, row?)  // calc hook
```

Invariants: table names unique workbook-wide and disjoint from <!-- req:sheet-tables-0018 -->
defined names; tables never overlap on a sheet; column names unique
within a table (case-insensitive); `columns.length` equals the range
width; totals row is the last range row iff `totalRow`.
