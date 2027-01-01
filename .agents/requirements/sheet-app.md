# Sheet app — contract <!-- req:sheet-app-0001 -->

Preserved contract detail (former plan: sheet-app.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:sheet-app-0002 -->

Status: Home Styles cell styles implemented 2026-12-28 (.agents/requirements/sheet-cell-styles.md); slice 6 implemented 2026-12-27 (workbook file / Backstage core, .agents/requirements/sheet-workbook-file.md); slice 5 implemented 2026-12-27 (extended function library + Insert Function catalogue, .agents/requirements/sheet-functions.md); slice 4 Name Manager/CF/validation editors; slice 3 (defined names workbook/sheet-scoped in calc + xlsx, conditional formatting + data validation model/server evaluation via `sheet.evaluateRules` + xlsx round-trip). Slice 2: criteria/lookup/text/date/statistical functions, CSV/TSV, templates, duplicate, statistics. Parity: `.agents/requirements/sheet.md`. <!-- req:sheet-app-0003 -->

## Architecture <!-- req:sheet-app-0004 -->

- Client: Univer (`@univerjs/presets` + `@univerjs/preset-sheets-core`, <!-- req:sheet-app-0005 -->
  maintainer-approved stack) renders the grid in the `sheet` panel; tools via
  the global toolbar; workbook list sidebar; localStorage mirror.
- Server: all processing. Formula calculation (`packages/server/src/sheet-calc.ts`), <!-- req:sheet-app-0006 -->
  `.xlsx` parsing/export via ExcelJS (`packages/server/src/sheet-xlsx.ts`),
  persistence in Postgres `sheet_workbooks` (per account, jsonb snapshot).
- Model: `packages/client/src/lib/sheet-model.ts` — the Univer snapshot subset Dockflow <!-- req:sheet-app-0007 -->
  persists (sheets, cellData with value/formula/style, merges, row/column
  dimensions, freeze panes), zod-validated at every boundary.
- API: `sheet.*` tRPC (list/get/create/update/delete, calculate, <!-- req:sheet-app-0008 -->
  importXlsx/exportXlsx, host-gated openFile/saveFile for workspace
  `.xlsx`). Every procedure is an MCP tool automatically
  (`dockflow_sheet_*`); panel is in the MCP catalogue.

## Calculation <!-- req:sheet-app-0009 -->

Server evaluator: arithmetic/comparison/concatenation/percent, cell and <!-- req:sheet-app-0010 -->
range refs incl. cross-sheet, dependency recursion with cycle detection,
core + slice-2 functions (SUMIF/S, COUNTIF/S, AVERAGEIF/S, MAXIFS/MINIFS,
SUMPRODUCT, VLOOKUP/HLOOKUP/XLOOKUP, INDEX/MATCH/XMATCH, CHOOSE, IFS/SWITCH/
IFNA/XOR, TEXTJOIN, LEFT/RIGHT/MID/FIND/SEARCH/SUBSTITUTE/REPLACE/REPT/EXACT/
PROPER/VALUE, DATE/TIME/YEAR..SECOND/WEEKDAY/EDATE/EOMONTH/DAYS, MEDIAN/MODE/
LARGE/SMALL/STDEV/VAR, ROUNDUP/DOWN/TRUNC/SIGN/EXP/LN/LOG/trig, IS*). Excel error codes
per cell. Export writes server-computed cached results alongside formulas.

## xlsx round-trip <!-- req:sheet-app-0011 -->

Values (number/string/boolean/date), formulas + cached results, merges, <!-- req:sheet-app-0012 -->
column widths, row heights, hidden rows/columns/sheets, freeze panes,
basic font/fill/alignment/number-format styles.

## Next slices <!-- req:sheet-app-0013 -->

Viewport-windowed sync + WebSocket computed diffs, broader function set, <!-- req:sheet-app-0014 -->
CF/validation panel UI, charts, pivot tables, print/PDF —
worked top-down through `.agents/requirements/sheet.md`.
Status: slice 15 implemented 2026-12-28 (Home Styles cell styles core, .agents/requirements/sheet-cell-styles.md); slice 6 implemented 2026-12-27 (workbook file / Backstage core, .agents/requirements/sheet-workbook-file.md); slice 5 implemented 2026-12-27 (extended function library + Insert Function catalogue, .agents/requirements/sheet-functions.md); slice 4 Name Manager/CF/validation editors; slice 3 (defined names workbook/sheet-scoped in calc + xlsx, conditional formatting + data validation model/server evaluation via `sheet.evaluateRules` + xlsx round-trip). Slice 2: criteria/lookup/text/date/statistical functions, CSV/TSV, templates, duplicate, statistics. Parity: `.agents/requirements/sheet.md`.
