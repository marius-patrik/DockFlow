# Sheet requirements — Formulas > Calculation <!-- req:sheet-calculation-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-calculation-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Formulas > Calculation). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-calculation-0003 -->

- Calculation options persisted on the workbook: Automatic, <!-- req:sheet-calculation-0004 -->
  Automatic Except Data Tables, Manual. Manual keeps stored values
  stale until Calculate Now / Calculate Sheet; the status report
  names the stale (dirty) cells so the sidebar shows Excel's
  "Calculate" indicator state. Automatic Except Data Tables skips
  `{=TABLE(...)}` data-table cells on automatic recalculation and
  includes them on Calculate Now.
- Calculate Now (workbook), Calculate Sheet (one sheet, precedents <!-- req:sheet-calculation-0005 -->
  still resolved workbook-wide), force full recalc (every formula
  cell, volatile cells re-rolled, stored values ignored as seeds).
- Iterative calculation: enable, max iterations (Excel default <!-- req:sheet-calculation-0006 -->
  100), max change (default 0.001). Circular formulas iterate from
  their stored values (0 when absent) until the largest change in a
  pass is below max change or the iteration cap hits; convergence
  and passes used are reported. With iteration off, cycles keep
  reporting `#CYCLE!`.
- Volatile functions (NOW, TODAY, RAND, RANDBETWEEN, OFFSET, <!-- req:sheet-calculation-0007 -->
  INDIRECT, CELL, INFO) are detected per formula; volatile cells
  always count as dirty and re-roll on every calculation pass.
- Dependency order: formula cells are topologically ordered from <!-- req:sheet-calculation-0008 -->
  direct precedents (defined names resolved, ranges capped);
  levels are reported (the parallel-calc unit), cycles are named.
  Dirty tracking compares stored `v` against the computed value.
- Precision as displayed: numeric formula results round to the <!-- req:sheet-calculation-0009 -->
  decimals in the cell's number-format pattern before dependents
  consume them (percent patterns scale, General/date/text patterns
  leave the value untouched).
- 1904 date system: DATE/TIME-adjacent serials, TODAY/NOW and <!-- req:sheet-calculation-0010 -->
  YEAR/MONTH/DAY/HOUR/MINUTE/SECOND/WEEKDAY/EDATE/EOMONTH shift
  by the 1,462-day epoch difference.
- External-link update setting (automatic / manual / never) plus <!-- req:sheet-calculation-0011 -->
  detection of external references (`[Book.xlsx]Sheet!A1`) in the
  status report, with the prompt decision derived from the setting.
- Calculation progress/cancel at the engine level: a progress <!-- req:sheet-calculation-0012 -->
  callback per cell and an AbortSignal checked between cells;
  stats report cells calculated, errors, changed, volatile,
  circular, iterations, duration. Streaming progress to the panel
  and multi-threaded evaluation stay open (levels are the unit a
  worker pool would consume; spill/dynamic-array ordering stays
  open with the dynamic-array section).

## Contract <!-- req:sheet-calculation-0013 -->

Model (`packages/client/src/lib/sheet-model.ts`), defaulted so old saves stay valid: <!-- req:sheet-calculation-0014 -->

<!-- req:sheet-calculation-0015 -->

```ts
workbook.calculation: {
  mode: 'auto' | 'autoExceptDataTables' | 'manual'   // default auto
  iterate: boolean                                    // default false
  maxIterations: number                               // 1..32767, default 100
  maxChange: number                                   // >0, default 0.001
  precisionAsDisplayed: boolean                       // default false
  date1904: boolean                                   // default false
  externalLinkUpdate: 'auto' | 'manual' | 'never'     // default auto
  fullCalcOnLoad: boolean                             // default false
}
```

Engine (`packages/server/src/sheet-calculation.ts` over SheetWorkbook + <!-- req:sheet-calculation-0016 -->
`SheetCalculator`): `calculationSettings`, `setCalculationSettings`,
`calculationStatus` (mode, dirty/stale cells, volatile cells,
circular cells, external links, prompt decision, dependency
levels), `calculateWorkbookNow` (scope workbook|sheet|full,
trigger auto|now, progress + AbortSignal, returns workbook with
computed `v` written plus stats), `isVolatileFormula`,
`isDataTableFormula`, `dependencyOrder`.

Calculator (`packages/server/src/sheet-calc.ts`) gains options: <!-- req:sheet-calculation-0017 -->
`seed` values for iterative passes, `iterative` cycle handling
(cycle reads the seed instead of throwing), `date1904` epoch
shift, `precisionAsDisplayed` rounding from the cell pattern.

Procedures (`packages/server/src/sheet-calculation-procedures.ts`, spread <!-- req:sheet-calculation-0018 -->
into the sheet router, auto-MCP): `calculationSettings`,
`setCalculationSettings`, `calculationStatus`, `calculateNow`,
`calculateSheet`, `calculateFull`.

Panel: `SheetCalculationSection` sidebar section (mode select, <!-- req:sheet-calculation-0019 -->
Calculate Now/Sheet/Full buttons, iterative enable + max
iterations/max change, precision-as-displayed, 1904, external-link
update select, status line with dirty/volatile/circular counts and
last-run stats), EN/CS/SK i18n (`sheet.calculation.*`). Workbook
extras preserve `calculation` across Univer snapshots.

xlsx: `calcPr` (calcMode auto/autoNoTable/manual, fullCalcOnLoad, <!-- req:sheet-calculation-0020 -->
iterate, iterateCount, iterateDelta) and `workbookPr date1904`
written into `xl/workbook.xml` on export and read back on import.

## Verification <!-- req:sheet-calculation-0021 -->

Unit tests `.dev/tests/unit/sheet-calculation.test.ts`: manual stale <!-- req:sheet-calculation-0022 -->
detection + Calculate Now/Sheet/Full, auto-except-data-tables
skipping TABLE cells on auto trigger, iterative convergence
(A1=B1/2+1 style fixed point) and non-convergence cap, volatile
detection/dirty, dependency order levels, precision as displayed,
1904 serial shift, external-link detection + prompt decision,
progress/cancel, xlsx calcPr/date1904 round-trip. Scoped biome on
touched files; full `tsc` caveat as in prior slices.
