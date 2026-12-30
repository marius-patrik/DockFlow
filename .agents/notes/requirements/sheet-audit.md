# Sheet requirements — Formulas > Formula Auditing

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [sheet.md](sheet.md)
(Formulas > Formula Auditing). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope

- Trace Precedents / Dependents: levelled walks over the dependency
  graph, cross-sheet references and defined names resolved, ranges
  expanded capped at 1,000 cells (truncation reported). Results list
  sheet, ref, level, formula and live value/error in the sidebar;
  grid arrows remain open (Univer overlay).
- Remove Arrows: clears the sidebar trace/evaluate state.
- Show Formulas: per-sheet `showFormulas` persisted on the worksheet
  model + sidebar toggle, preserved across Univer snapshots; the
  Univer grid honouring it remains open.
- Error Checking: one server scan reporting error cells (Excel error
  code), circular references (full cycle path), inconsistent
  formulas (relative-pattern minority against a column majority),
  numbers stored as text, and references to empty cells. Findings
  are clickable to set the audit ref; Evaluate shows the steps.
- Evaluate Formula: subexpressions in evaluation order with live
  values/errors, rendered back from the parser AST.
- Watch Window: `workbook.watches` persisted (sheetId + ref, max
  256), add/remove from the sidebar, rows show sheet/ref/formula/
  value live from the server calculator; dockable window open.

## Contract

Model (`packages/client/src/lib/sheet-model.ts`), defaulted so old saves stay valid:

```ts
worksheet.showFormulas: boolean        // default false
workbook.watches: { sheetId, ref }[]   // default [], max 256
```

Engine (`packages/server/src/sheet-audit.ts`, over SheetWorkbook + the
existing parser/calculator): `tracePrecedents`, `traceDependents`,
`errorCheck` (findings + cycles), `evaluateSteps`, `watchRows`,
`addWatch`, `removeWatch`, `setShowFormulas`, `directPrecedents`
(range-capped, defined-name resolving), `parseAuditRef`
(`Sheet1!B2`, quoted sheet names, `$` refs).

Procedures (`packages/server/src/sheet-audit-procedures.ts`, spread into the
sheet router, auto-MCP): `tracePrecedents`, `traceDependents`,
`errorCheck`, `evaluateFormulaSteps`, `watches`, `addWatch`,
`removeWatch`, `setShowFormulas`.

Panel: `SheetAuditSection` sidebar section (ref input, trace/remove/
error-check/evaluate/show-formulas actions, findings + steps lists,
Watch Window add/remove + rows), EN/CS/SK i18n (`sheet.audit.*`).
Workbook extras preserve `watches`; per-sheet extras preserve
`showFormulas` across Univer snapshots.


## Verification

Unit tests `.dev/tests/unit/sheet-audit.test.ts` (trace levels + defined
names, dependents, error/number-as-text/empty-reference findings,
circular + inconsistent detection, evaluate steps, watch/show
persistence).
