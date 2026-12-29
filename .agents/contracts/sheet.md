---
title: Sheet contract
status: partial
updated: 2026-12-29
---

# Sheet

Status: partial (PRD §5.12). The Univer grid with a server formula
engine is live; Excel parity stands at 240/865 in
[requirements/sheet.md](../requirements/sheet.md) and resumes after
the freeze (PRD §10). Open gaps include viewport-windowed sync with
WebSocket computed diffs, pivot tables, print/PDF depth, and the
remaining checklist clauses.

## Purpose

The `sheet` panel edits workbooks — cells, formulas, formatting,
tables, charts, data tools — with all calculation and file conversion
on the server, so results are identical for the UI, agents, and
exports.

## Behaviour and interfaces

- Univer renders the grid; tools register through the global toolbar,
  omnibar, context menus, and keybindings, with a workbook list
  sidebar consistent with the main sidebar. EN/CS/SK throughout.
- Server formula engine: arithmetic/comparison/concatenation/percent,
  cell and range refs including cross-sheet, dependency recursion with
  cycle detection, and core plus criteria/lookup/text/date/statistical
  functions, with Excel error codes per cell.
- Defined names (workbook/sheet-scoped), conditional formatting and
  data validation with Name Manager and rules editors, an Insert
  Function catalogue, workbook properties and inspection, find/replace
  and Go To, sort/filter and data tools, clipboard and fill
  operations, structural cell operations with reference rewriting,
  Home formatting and styles, bound tables with structured references,
  outline groups and subtotals, hyperlinks and symbols, templates.

## API, data and persistence

- Model `src/lib/sheet-model.ts`: the Univer snapshot subset Dockflow
  persists (sheets, cellData with value/formula/style, merges,
  row/column dimensions, freeze panes), zod-validated at every
  boundary.
- tRPC `sheet.*`: list/get/create/update/delete, calculate,
  `evaluateRules`, importXlsx/exportXlsx, and host-gated
  openFile/saveFile for workspace `.xlsx`. Every procedure is an MCP
  tool automatically (`dockflow_sheet_*`, ADR-0028).
- Workbooks persist in Postgres `sheet_workbooks` (per account, jsonb
  snapshot) with a localStorage mirror. xlsx/CSV/TSV round-trip
  covers values, formulas with server-computed cached results, merges,
  dimensions, hidden rows/columns/sheets, freeze panes, and basic
  styles; calculation (`src/server/sheet-calc.ts`) and xlsx handling
  (`src/server/sheet-xlsx.ts`, ExcelJS) run on the server.

## Configuration

Workbook-level configuration (defined names, rules, styles, themes,
page setup, view state) lives in the workbook model and round-trips
through xlsx where the format carries it; panel behaviour follows the
shell settings, theme registry, and profile layers. There is no
dedicated `sheet` namespace in `settings.yaml` today; adding one
follows the schema-driven settings contract when panel-level
preferences land.

## Invariants and security

- Calculation is server-authoritative (ADR-0017): the client sends
  edits and renders returned values, and exports write the same
  server-computed cached results beside formulas.
- Every procedure requires a session and is scoped to the owning
  account; workspace file open/save is host-access gated and passes
  the workspace-path guard.
- Formula evaluation is bounded and cycle-safe; invalid input yields
  Excel error codes in cells, never a crashed workbook.

## Verification

`.dev/scripts/sheet-smoke.ts` exercises calculation, rules evaluation, and
xlsx round-trip; `bun run verify` gates unit tests, format, and UI
screenshots. Parity boxes flip only on end-to-end verification
(ADR-0022).

## Links

- Product: [PRD §5.12](../PRD.md); requirements:
  [requirements/sheet.md](../requirements/sheet.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [sheet-app](../notes/plans/sheet-app.md) (master plan +
  contract) and the `sheet-*.md` slice contracts in
  [notes/plans/](../notes/plans/) (calculation, functions, workbook
  file, cell styles, charts, tables, sort/filter, structure, view,
  what-if, audit, and the rest)
- Sibling contracts: [shell.md](shell.md), [slide.md](slide.md),
  [document.md](document.md)
