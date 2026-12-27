# Sheet app — contract

Status: slice 1 implemented 2026-12-27. Parity: `docs/parity/sheet.md`.

## Architecture

- Client: Univer (`@univerjs/presets` + `@univerjs/preset-sheets-core`,
  Patrik-approved stack) renders the grid in the `sheet` panel; tools via
  the global toolbar; workbook list sidebar; localStorage mirror.
- Server: all processing. Formula calculation (`src/server/sheet-calc.ts`),
  `.xlsx` parsing/export via ExcelJS (`src/server/sheet-xlsx.ts`),
  persistence in Postgres `sheet_workbooks` (per account, jsonb snapshot).
- Model: `src/lib/sheet-model.ts` — the Univer snapshot subset Dockflow
  persists (sheets, cellData with value/formula/style, merges, row/column
  dimensions, freeze panes), zod-validated at every boundary.
- API: `sheet.*` tRPC (list/get/create/update/delete, calculate,
  importXlsx/exportXlsx, host-gated openFile/saveFile for workspace
  `.xlsx`). Every procedure is an MCP tool automatically
  (`dockflow_sheet_*`); panel is in the MCP catalogue.

## Calculation

Server evaluator: arithmetic/comparison/concatenation/percent, cell and
range refs incl. cross-sheet, dependency recursion with cycle detection,
core functions (SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, COUNTBLANK,
PRODUCT, ABS, SQRT, POWER, ROUND, INT, MOD, LEN, UPPER, LOWER, TRIM,
CONCAT, AND, OR, NOT, IF, IFERROR, PI, TODAY, NOW). Excel error codes
per cell. Export writes server-computed cached results alongside formulas.

## xlsx round-trip

Values (number/string/boolean/date), formulas + cached results, merges,
column widths, row heights, hidden rows/columns/sheets, freeze panes,
basic font/fill/alignment/number-format styles.

## Next slices

Viewport-windowed sync + WebSocket computed diffs, broader function set,
conditional formatting, data validation, charts, pivot tables, print/PDF —
worked top-down through `docs/parity/sheet.md`.
