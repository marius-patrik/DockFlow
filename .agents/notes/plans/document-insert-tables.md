# Document Insert > Tables (Word parity §3)

Status: implemented 2026-12-27. Contract for the Tables remainder of
`.agents/notes/requirements/document.md` §3 (the grid picker already existed; the full
§14 table feature set, Draw Table and embedded Excel objects stay open).

## Engine — `packages/client/src/lib/document/insert-tables.ts` (pure, no tiptap imports)

Operates on plain Tiptap JSON blocks, shared by the editor table bar and
the server `document.insert.*` procedures (auto-MCP), same pattern as
`insert-pages.ts`.

- `normalizeInsertTableSpec(input)` — trust boundary for the Insert Table
  dialog: `columns` 1–63 (Word's column cap), `rows` 1–500,
  `autoFit: 'fixed' | 'contents' | 'window'`, `fixedColumnWidthCm`
  0.5–30 (default 2.5), `rememberDimensions` boolean. Junk repairs to
  the 3×3 / fixed-width defaults.
- `buildTableBlock(cellText, options)` — table JSON from a string matrix
  (ragged rows padded). First row is `tableHeader` when `headerRow`.
  AutoFit is real column geometry via cell `colwidth` (px at 96 dpi):
  fixed = the chosen width per column, window = equal shares of the
  16 cm text width, contents = no `colwidth` (browser auto layout).
- `textToTableRows(text, separator, other?)` — Convert Text to Table:
  separators `paragraphs` (one column), `tabs`, `commas` (quote-aware,
  `""` escape), `other` (single character). Blank lines dropped; rows
  padded to the widest row.
- `tableBlockToText(block, separator, other?)` — Convert Table to Text:
  cell text (all descendant text, paragraphs joined with a space) joined
  by tab / comma (quoted when needed) / other character / paragraph
  breaks. Round-trips with `textToTableRows` for tabs and commas.
- `QUICK_TABLES` + `buildQuickTable(id, params)` — Quick Tables gallery
  as data: month calendar (generated for a year/month, Monday-first,
  localised weekday header supplied by the caller), tabular list,
  invoice, meeting agenda, comparison. Each builds a headed table block
  with editable placeholder text.

## Server — `document.insert.*` (protected, zod-bounded, auto-MCP)

- `table` — spec in, `{ spec, block }` out.
- `quickTables` — gallery catalogue; `quickTable` — id + optional
  year/month/weekday labels, block out.
- `convertTextToTable` — text + separator (+ other, headerRow) → block.
- `convertTableToText` — table block JSON + separator → text.

Agents get the identical conversion the UI runs; no bespoke AI path.

## UI — `packages/client/src/components/document/DocumentTableBar.tsx`

Transient bar (find/insert-bar pattern, no in-panel toolbar), opened by
the existing Insert table toolbar action; replaces the inline grid
picker in `WysiwygEditor.tsx`:

- Grid picker (10×8, unchanged behaviour) + Insert Table dialog fields:
  columns, rows, AutoFit behaviour (fixed width cm / fit contents / fit
  window), remember dimensions for new tables (localStorage
  `dockflow-document-table-dimensions`, restored on open).
- Quick Tables gallery buttons.
- Convert: separator choice (paragraphs/tabs/commas/other + character),
  header-row toggle, Convert selection to table (selected text, one row
  per line; falls back to the current paragraph), Convert table to text
  (enabled inside a table; replaces the table with paragraphs).

Insertions go through `editor.commands.insertContent` so undo, dirty
tracking and the Typst serializer see ordinary table blocks.
