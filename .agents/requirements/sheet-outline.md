# Sheet requirements — Data > Outline & Subtotal <!-- req:sheet-outline-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-outline-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Data > Outline). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-outline-0003 -->

- Group / ungroup rows and columns: outline levels 1–7 (Excel cap), <!-- req:sheet-outline-0004 -->
  grouping a range raises its level by one (clamped), ungroup lowers
  it; contiguous runs at a level are the groups, the row/column after
  (or before, per settings) a run is its summary.
- Show/hide detail: collapse/expand a group (detail rows/columns get <!-- req:sheet-outline-0005 -->
  `hd` hidden flags), show to level N (level buttons 1–8 semantics:
  everything deeper than N-1 collapses), expand/collapse all.
- Outline settings: summary rows below / above, summary columns <!-- req:sheet-outline-0006 -->
  right / left, outline symbols shown/hidden (stored + reported;
  grid margin rendering is Univer's surface, sidebar is ours).
- Auto Outline: derive groups from summary formulas — a row whose <!-- req:sheet-outline-0007 -->
  formula aggregates a contiguous block directly above (SUM/AVERAGE/
  SUBTOTAL/… over one column range ending on the previous row)
  groups that block; nested summaries nest levels.
- Subtotal dialog: at each change in a key column, insert a subtotal <!-- req:sheet-outline-0008 -->
  row with `SUBTOTAL(10x, …)` per chosen column (sum/count/average/
  max/min/product/countNums/stdDev/var), label `<key> Total`, grand
  total row, detail rows grouped (level 1, grand-total block level
  2 outline like Excel), replace existing subtotals option, page
  break between groups (stored row breaks), summary below/above data.
- Remove subtotals: delete inserted subtotal/grand-total rows and <!-- req:sheet-outline-0009 -->
  the outline they created, restoring the data block.
- xlsx round-trip: row/column `outlineLevel` + hidden, worksheet <!-- req:sheet-outline-0010 -->
  outline properties (summaryBelow/summaryRight), row page breaks,
  via ExcelJS.

Open in the parity checklist ([sheet.md](sheet.md)): +/- margin buttons and <!-- req:sheet-outline-0011 -->
level buttons rendered in the grid gutter (Univer surface; sidebar
section + MCP procedures are the entry points), SUBTOTAL ignoring
filtered rows in calc (separate Sort & Filter box).

## Contract <!-- req:sheet-outline-0012 -->

Model (`packages/client/src/lib/sheet-model.ts`): each worksheet gains `outline` <!-- req:sheet-outline-0013 -->
(defaulted, old saves valid):

<!-- req:sheet-outline-0014 -->

```ts
interface SheetOutline {
  summaryBelow: boolean;   // default true
  summaryRight: boolean;   // default true
  showSymbols: boolean;    // default true
  rowLevels: Record<string, number>;    // row -> 1..7
  columnLevels: Record<string, number>; // column -> 1..7
  collapsedRows: number[];    // summary-row indexes collapsed
  collapsedColumns: number[]; // summary-column indexes collapsed
  rowBreaks: number[];        // manual page breaks before row
}
```

Pure engine `packages/client/src/lib/sheet-outline.ts` over `SheetWorkbook` <!-- req:sheet-outline-0015 -->
(server-side processing rule), procedures in
`packages/server/src/sheet-outline-procedures.ts` spread into the sheet
router (auto-project as MCP tools), sidebar section
`packages/client/src/components/sheet/sheet-outline-section.tsx`, EN/CS/SK keys
under `sheet.outline.*`.

<!-- req:sheet-outline-0016 -->

```ts
outlineInfo(workbook, { sheetName? }): { sheet, settings, rowGroups, columnGroups, maxRowLevel, maxColumnLevel }
groupRange(workbook, { sheetName?, range, axis: 'rows'|'columns' })
ungroupRange(workbook, { sheetName?, range, axis })
setGroupCollapsed(workbook, { sheetName?, axis, summaryIndex, collapsed })
showOutlineLevel(workbook, { sheetName?, axis, level })  // 1..8
setOutlineSettings(workbook, { sheetName?, summaryBelow?, summaryRight?, showSymbols? })
autoOutline(workbook, { sheetName?, range? })
applySubtotals(workbook, { sheetName?, range, groupByColumn, columns, fn, replace?, pageBreakBetween?, summaryBelow? })
removeSubtotals(workbook, { sheetName?, range? })
clearOutline(workbook, { sheetName? })
```

Subtotal rows are recognised on removal by their `SUBTOTAL(10x,…)` <!-- req:sheet-outline-0017 -->
formulas plus the `<key> Total` / `Grand Total` label, so removal
works on files that round-tripped through xlsx.
