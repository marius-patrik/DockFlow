# Sheet app — contract

Status: Home Styles cell styles implemented 2026-12-28 (.agents/notes/requirements/sheet-cell-styles.md); slice 6 implemented 2026-12-27 (workbook file / Backstage core, .agents/notes/requirements/sheet-workbook-file.md); slice 5 implemented 2026-12-27 (extended function library + Insert Function catalogue, .agents/notes/requirements/sheet-functions.md); slice 4 Name Manager/CF/validation editors; slice 3 (defined names workbook/sheet-scoped in calc + xlsx, conditional formatting + data validation model/server evaluation via `sheet.evaluateRules` + xlsx round-trip). Slice 2: criteria/lookup/text/date/statistical functions, CSV/TSV, templates, duplicate, statistics. Parity: `.agents/notes/requirements/sheet.md`.

## Architecture

- Client: Univer (`@univerjs/presets` + `@univerjs/preset-sheets-core`,
  maintainer-approved stack) renders the grid in the `sheet` panel; tools via
  the global toolbar; workbook list sidebar; localStorage mirror.
- Server: all processing. Formula calculation (`packages/server/src/sheet-calc.ts`),
  `.xlsx` parsing/export via ExcelJS (`packages/server/src/sheet-xlsx.ts`),
  persistence in Postgres `sheet_workbooks` (per account, jsonb snapshot).
- Model: `packages/client/src/lib/sheet-model.ts` — the Univer snapshot subset Dockflow
  persists (sheets, cellData with value/formula/style, merges, row/column
  dimensions, freeze panes), zod-validated at every boundary.
- API: `sheet.*` tRPC (list/get/create/update/delete, calculate,
  importXlsx/exportXlsx, host-gated openFile/saveFile for workspace
  `.xlsx`). Every procedure is an MCP tool automatically
  (`dockflow_sheet_*`); panel is in the MCP catalogue.

## Calculation

Server evaluator: arithmetic/comparison/concatenation/percent, cell and
range refs incl. cross-sheet, dependency recursion with cycle detection,
core + slice-2 functions (SUMIF/S, COUNTIF/S, AVERAGEIF/S, MAXIFS/MINIFS,
SUMPRODUCT, VLOOKUP/HLOOKUP/XLOOKUP, INDEX/MATCH/XMATCH, CHOOSE, IFS/SWITCH/
IFNA/XOR, TEXTJOIN, LEFT/RIGHT/MID/FIND/SEARCH/SUBSTITUTE/REPLACE/REPT/EXACT/
PROPER/VALUE, DATE/TIME/YEAR..SECOND/WEEKDAY/EDATE/EOMONTH/DAYS, MEDIAN/MODE/
LARGE/SMALL/STDEV/VAR, ROUNDUP/DOWN/TRUNC/SIGN/EXP/LN/LOG/trig, IS*). Excel error codes
per cell. Export writes server-computed cached results alongside formulas.

## xlsx round-trip

Values (number/string/boolean/date), formulas + cached results, merges,
column widths, row heights, hidden rows/columns/sheets, freeze panes,
basic font/fill/alignment/number-format styles.

## Next slices

Viewport-windowed sync + WebSocket computed diffs, broader function set,
CF/validation panel UI, charts, pivot tables, print/PDF —
worked top-down through `.agents/notes/requirements/sheet.md`.
Status: slice 15 implemented 2026-12-28 (Home Styles cell styles core, .agents/notes/requirements/sheet-cell-styles.md); slice 6 implemented 2026-12-27 (workbook file / Backstage core, .agents/notes/requirements/sheet-workbook-file.md); slice 5 implemented 2026-12-27 (extended function library + Insert Function catalogue, .agents/notes/requirements/sheet-functions.md); slice 4 Name Manager/CF/validation editors; slice 3 (defined names workbook/sheet-scoped in calc + xlsx, conditional formatting + data validation model/server evaluation via `sheet.evaluateRules` + xlsx round-trip). Slice 2: criteria/lookup/text/date/statistical functions, CSV/TSV, templates, duplicate, statistics. Parity: `.agents/notes/requirements/sheet.md`.
