# Document requirements — Tables (§14) <!-- req:document-tables-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-tables-0002 -->
parity state and open clauses live in [document.md](document.md)
(§14 Tables). No profile special cases.

Word parity §14 Tables (full feature set), building on §3 Insert > Tables <!-- req:document-tables-0003 -->
(`.agents/requirements/document-insert-tables.md`). Pure engine
`packages/client/src/lib/document/tables.ts` (no tiptap imports, plain JSON), shared by the
editor table bar and server `document.tables.*` procedures (auto-MCP).
No new dependencies, no profile special cases.

## Model <!-- req:document-tables-0004 -->

- `TableProperties`: alignment (left/center/right), indentCm, text wrapping <!-- req:document-tables-0005 -->
  (none/around), cell margins (top/bottom/left/right cm), cell spacing cm,
  alt-text title/description, direction (ltr/rtl), style id, style options
  (header row, total row, banded rows/columns, first/last column),
  repeat header rows, allow row break across pages. Junk-tolerant
  normalisation at the trust boundary; unknown style ids fall back to plain.
- `TABLE_STYLES` gallery: the full Word built-in set, 84 styles <!-- req:document-tables-0006 -->
  (Plain 7 / Light 21 / Medium 49 / Dark 7; Shading, List and Grid in
  each theme Accent 1–6), each with `name` + `family`;
  `tableStyleGallery()` groups them for pickers and the table bar renders
  family optgroups. The original seven ids stay first so stored documents
  keep resolving. Each style carries header/banded/
  total/first-column shading + header/total bold + border colour/width.
  `resolveTableStyle` maps properties + grid size to per-cell
  `{shading, bold}` honouring the style options.
- Grid ops over a cell matrix (`TableCellModel`: text, colspan, rowspan, <!-- req:document-tables-0007 -->
  shading, verticalAlign, textDirection): insert/delete rows and columns,
  insert/delete cells with shift right/down/left/up, merge a rectangle,
  split a merged cell, split table at row, sort rows by multiple keys
  (text/number/date, ascending/descending, header excluded), distribute
  column widths evenly, AutoFit widths from content length, repeat-header
  and row-break flags per row.
- Formulas (Word table formulas): `evaluateTableFormula` over a numeric <!-- req:document-tables-0008 -->
  grid — SUM/AVERAGE/COUNT/MAX/MIN/PRODUCT, IF, ROUND, ABS, INT, MOD,
  SIGN, DEFINED, TRUE/FALSE, AND/OR/NOT; A1 references, ranges (A1:B3),
  positional ABOVE/LEFT/BELOW/RIGHT, arithmetic + - * / ^ %, comparisons,
  bookmark references supplied as a name→value map, number-format switch
  (`#,##0.00`, `0%`, currency prefix). Errors return a Word-style
  `!Syntax Error` / `!Undefined Bookmark` result, never throw.

## Server (auto-MCP) <!-- req:document-tables-0009 -->

`document.tables.styles`, `document.tables.properties` (normalise + <!-- req:document-tables-0010 -->
resolved style grid), `document.tables.operate` (grid op dispatch),
`document.tables.formula` (evaluate + formatted result). Bounded zod
inputs (grid ≤ 200×63, text caps).

## Panel <!-- req:document-tables-0011 -->

Table bar gains, when the caret is in a table: style gallery select + <!-- req:document-tables-0012 -->
style-option toggles, alignment, repeat-header toggle, merge/split cells,
split table, sort, distribute columns, formula field with result readout.
Editor ops use the tiptap table commands; style/properties/formula maths
come from the shared engine.

## Honest partials <!-- req:document-tables-0013 -->

Nested tables, tables in header/footer/text box/footnote, border painter, <!-- req:document-tables-0014 -->
diagonal borders, draw-table pen/eraser, custom table-style authoring,
Excel paste-as-linked-object, and mail-merge directory output stay open
(annotated in the parity checklist).
