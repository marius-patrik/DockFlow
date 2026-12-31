# Sheet requirements — Home Clipboard, Fill, AutoSum <!-- req:sheet-clipboard-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-clipboard-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Home > Clipboard + Editing). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-clipboard-0003 -->

- Copy a range into a serialisable payload (cells with offsets, source <!-- req:sheet-clipboard-0004 -->
  sheet/range); Paste at a destination cell with Paste Special modes:
  all, formulas, values, formats, formulas + number formats, values +
  number formats, all except borders. Relative formula references
  shift by the paste delta (`$` anchors hold, quoted strings and
  function names untouched).
- Paste Special operations add/subtract/multiply/divide over numeric <!-- req:sheet-clipboard-0005 -->
  destination cells, skip-blanks, transpose.
- Paste link: destination cells become absolute `=Sheet!$A$1` formulas. <!-- req:sheet-clipboard-0006 -->
- Cut: move a range (snapshot first, overlap-safe), source cleared. <!-- req:sheet-clipboard-0007 -->
- Format Painter: style-only paste (single use from the sidebar). <!-- req:sheet-clipboard-0008 -->
- Fill Down/Right/Up/Left across a range from its first row/column, <!-- req:sheet-clipboard-0009 -->
  with relative-reference adjustment.
- Series fill: linear, growth, and date (day/weekday/month/year) <!-- req:sheet-clipboard-0010 -->
  series with step value, optional stop value, down or right.
- AutoSum with smart range detection (contiguous numbers above, else <!-- req:sheet-clipboard-0011 -->
  left) for SUM / AVERAGE / COUNT / MAX / MIN; writes the formula at
  the target cell and reports the detected range.

Open in the parity checklist ([sheet.md](sheet.md)): paste comments/validation/ <!-- req:sheet-clipboard-0012 -->
theme/column-widths modes, paste options floating toolbar, paste as
picture/linked picture, clipboard history pane, marching-ants marquee,
cross-app HTML/RTF paste, insert cut cells shifting, Format Painter
double-click lock, Flash Fill, fill-handle drag options.

## Contract <!-- req:sheet-clipboard-0013 -->

Pure engine `plugins/sheet/functions/sheet-clipboard.ts` over `SheetWorkbook` <!-- req:sheet-clipboard-0014 -->
(server-side processing rule: procedures run it; the panel renders
options, holds the copy payload, and applies the returned workbook):

<!-- req:sheet-clipboard-0015 -->

```ts
copyCells(workbook, { sheetName?, range }): { payload }
pasteCells(workbook, { payload, sheetName?, destination, mode?,
  operation?, skipBlanks?, transpose? }): { workbook, pasted }
cutCells(workbook, { sheetName?, range, destinationSheet?, destination })
  : { workbook, moved }
fillRange(workbook, { sheetName?, range, direction }): { workbook, filled }
seriesFill(workbook, { sheetName?, range, type, step?, stop?, dateUnit? })
  : { workbook, filled }
autoSum(workbook, { sheetName?, target, fn? })
  : { workbook, formula, range }
```

Payload: `{ sourceSheet, sourceRange, rows, columns, cells: [{ row, <!-- req:sheet-clipboard-0016 -->
column, cell }] }` with offsets from the range origin; validated by
zod at the procedure boundary. Style ids resolve through
`workbook.styles` when a mode needs a partial style (number format
only, except borders).

Procedures (auto-MCP): `sheet.copy`, `sheet.paste`, `sheet.cut`, <!-- req:sheet-clipboard-0017 -->
`sheet.fill`, `sheet.series`, `sheet.autoSum`. Panel: **Clipboard &
fill** sidebar section (source range, destination, mode/operation
selects, skip-blanks/transpose, copy/paste/cut/format-painter/paste-
link, fill direction, series type/step, AutoSum function). EN/CS/SK
`sheet.clipboard.*`.

## Verification <!-- req:sheet-clipboard-0018 -->

Unit tests `.dev/tests/unit/sheet-clipboard.test.ts` (copy/paste modes, <!-- req:sheet-clipboard-0019 -->
reference shifting with anchors/strings, operations, skip-blanks,
transpose, paste link, cut overlap, fill four directions, series
linear/growth/date/weekday/stop, AutoSum above/left/none);
`.dev/scripts/sheet-smoke.ts` slice-9 checks; i18n parity.
