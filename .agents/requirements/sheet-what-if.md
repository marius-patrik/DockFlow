# Sheet requirements — Data Tools: What-If, Consolidate, Flash Fill

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [sheet.md](sheet.md)
(Data > What-If + Data Tools). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope

- **Goal Seek** (Data > What-If Analysis): set cell (formula), to value,
  by changing cell (numeric, non-formula). Secant iteration with numeric
  derivative fallback, max 100 iterations, tolerance 1e-9 relative.
  Returns solved workbook (changing cell written, dependents recalculated
  server-side) or `found:false` with the best attempt — never fakes a solve.
- **Data Table**: one-variable (row or column input) and two-variable
  (row + column inputs). Writes the Excel layout at a destination:
  input values along the top row / left column, result formula reference
  in the corner, `=TABLE(rowInput,columnInput)` formulas in the body with
  computed values. Body cells are real TABLE formulas, so slice-19
  Automatic Except Data Tables detection applies.
- **Scenario Manager**: scenarios persist on the workbook
  (`workbook.scenarios`: id, name, sheetId, changing cells ref+value,
  comment, result cells). Add/edit (upsert by id), delete, show (apply
  changing values + recalc), merge (import scenarios from another
  workbook, name collisions renamed `Name (2)`), summary report
  (new sheet: changing/result cell values per scenario vs current).
  Scenario pivot report stays open (noted in parity).
- **Consolidate**: function (sum/average/count/max/min/product/stdDev/var),
  source ranges (sheet-qualified A1 ranges), top-row / left-column labels,
  destination cell, create-links writes `=SUM(...)`-style formulas instead
  of values where the function maps to a worksheet function.
- **Flash Fill**: examples (source text -> filled text pairs) + source
  column values; infers substring / prefix / suffix / case / concatenation
  pattern from examples, applies to the rest, reports per-row confidence
  and unmatched rows instead of guessing silently.

## Architecture

- All processing server-side (`packages/server/src/sheet-what-if.ts`); procedures in
  `sheet-what-if-procedures.ts` spread into the sheet router, auto-MCP.
- Client: `sheet-what-if-section.tsx` sidebar section (inputs + buttons +
  result line), wired in `SheetPanel.tsx`, i18n en/cs/sk `sheet.whatIf`.
- Model: `sheetScenarioSchema` + `workbook.scenarios` (default `[]`,
  backward compatible). Scenarios persist in Dockflow JSON; xlsx scenario
  round-trip is a follow-up (ExcelJS has no scenario writer).
- Refs: `Sheet1!B2`, `'My Sheet'!B2` or bare `B2` (first sheet).

## Verification

- `.dev/tests/unit/sheet-what-if.test.ts`: goal seek linear + non-linear +
  unsolvable, data table 1-var column/row + 2-var, scenario
  add/show/delete/merge/summary, consolidate labels + links, flash fill
  substring/concat/case + unmatched reporting.
- Biome format/lint on touched files, scoped typecheck if load allows.
