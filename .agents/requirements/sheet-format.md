# Sheet requirements — Home Font, Alignment, Number formatting <!-- req:sheet-format-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-format-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Home > Font + Alignment + Number). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-format-0003 -->

- Font: family, size (set + increase/decrease), bold/italic, <!-- req:sheet-format-0004 -->
  underline single/double/accounting variants, strikethrough,
  superscript/subscript, font colour, fill colour / no fill.
- Borders: presets (bottom/top/left/right/all/outside/thick box/ <!-- req:sheet-format-0005 -->
  double bottom/none), line style, colour, per-edge + diagonal
  application (More borders data path).
- Alignment: horizontal left/centre/right/justify/distributed/fill/ <!-- req:sheet-format-0006 -->
  centre-across-selection, vertical top/middle/bottom/justify/
  distributed, wrap, shrink-to-fit, indent increase/decrease,
  orientation angle + vertical text, text direction LTR/RTL,
  Merge & Center / Merge Across / Merge Cells / Unmerge.
- Number: preset catalogue (General, Number, Currency, Accounting, <!-- req:sheet-format-0007 -->
  Short/Long Date, Time, Percentage, Fraction, Scientific, Text,
  comma, percent button), custom pattern, decimals increase/decrease,
  negative styles via pattern, sample preview renderer (numbers,
  percent, currency/accounting, date/time serials incl. elapsed,
  fractions, scientific, text, red/parenthesised negatives).
- Clear formats (content kept). Format applies to ranges and to <!-- req:sheet-format-0008 -->
  whole rows/columns (`A:A`, `1:1` ranges materialise cells in the
  used extent).
- xlsx round-trip for the above style fields (font, fill, borders <!-- req:sheet-format-0009 -->
  incl. diagonals, alignment flat `ht/vt/tb`, indent, rotation,
  shrink, number format). Fixes the pre-existing nested `al` style
  shape that Univer never read.

Open in the parity checklist ([sheet.md](sheet.md)): rich-text runs within a <!-- req:sheet-format-0010 -->
cell, theme-colour resolution on theme change, draw-borders pointer
modes, Format Cells dialog tabs as a dialog surface (engine + sidebar
cover the options), recent/theme colour galleries in the picker,
general-format auto-detection on entry, stored-as-text warnings.

## Contract <!-- req:sheet-format-0011 -->

Pure engine `packages/client/src/lib/sheet-format.ts` over `SheetWorkbook` <!-- req:sheet-format-0012 -->
(server-side processing rule: procedures run it; the panel renders
controls and applies the returned workbook). Styles resolve through
`workbook.styles` ids; patches write inline style objects.

<!-- req:sheet-format-0013 -->

```ts
applyCellFormat(workbook, { sheetName?, range, format }): { workbook, formatted }
mergeCells(workbook, { sheetName?, range, mode? }): { workbook, merged }
unmergeCells(workbook, { sheetName?, range }): { workbook, unmerged }
formatCatalogue(): { fonts, numberFormats, borderPresets, borderStyles }
previewNumberFormat(value, pattern): string
```

`format` patch fields (all optional, `null` clears): fontFamily, <!-- req:sheet-format-0014 -->
fontSize, fontSizeDelta, bold, italic, underline
(none|single|double|singleAccounting|doubleAccounting),
strikethrough, baseline (normal|superscript|subscript), fontColor,
fillColor, border { preset, style, color, edges? }, horizontal,
vertical, wrap, shrinkToFit, indent / indentDelta, orientation
(angle degrees or 'vertical'), textDirection, numberFormat
(preset id or pattern), decimalsDelta, clearFormats.

Procedures (auto-MCP): `sheet.format`, `sheet.mergeCells`, <!-- req:sheet-format-0015 -->
`sheet.unmergeCells`, `sheet.formatCatalogue`,
`sheet.numberFormatPreview`. Panel: **Format** sidebar section
(range, font family/size, B/I/U/S, colours, borders, alignment,
merge, number format + preview). EN/CS/SK `sheet.format.*`.

## Verification <!-- req:sheet-format-0016 -->

Unit tests `.dev/tests/unit/sheet-format.test.ts` (font/colour/border <!-- req:sheet-format-0017 -->
presets + diagonals, alignment/indent/orientation, merge modes,
number presets + preview matrix, decimals, clear formats, style-id
resolution, whole-column range); `.dev/scripts/sheet-smoke.ts` slice-11
checks incl. xlsx style round-trip; i18n parity.
