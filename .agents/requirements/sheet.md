# Sheet — Excel Parity Checklist

## Implemented requirements

## Sheet

Status: partial (PRD §5.12). The Univer grid with a server formula
engine is live; counted boxes at the last contract extraction:
233 checked / 621 open in the checklist below, which is the
parity record, and parity work resumes after the freeze
(PRD §10). Checklist annotations record slices through 23,
beyond the master plan's slice-15 status. The exact architecture,
calculation and xlsx contract from the master plan is in the
Contract section below, merged with the module contracts that
carry the per-module detail; future remainder, open decisions
and honest partials are not in this header and live in the open
checklist boxes.

### Purpose

The `sheet` panel edits workbooks — cells, formulas, formatting,
tables, charts, data tools — with all calculation and file conversion
on the server, so results are identical for the UI, agents, and
exports.

### Behaviour and interfaces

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

### API, data and persistence

- Model `plugins/sheet/functions/sheet-model.ts`: the Univer snapshot subset Dockflow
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
  styles; calculation (`packages/server/src/sheet-calc.ts`) and xlsx handling
  (`packages/server/src/sheet-xlsx.ts`, ExcelJS) run on the server.

### Configuration

Workbook-level configuration (defined names, rules, styles, themes,
page setup, view state) lives in the workbook model and round-trips
through xlsx where the format carries it; panel behaviour follows the
shell settings, theme registry, and profile layers. There is no
dedicated `sheet` namespace in `settings.yaml` today; adding one
follows the schema-driven settings contract when panel-level
preferences land.

### Invariants and security

- Calculation is server-authoritative (ADR-0017): the client sends
  edits and renders returned values, and exports write the same
  server-computed cached results beside formulas.
- Every procedure requires a session and is scoped to the owning
  account; workspace file open/save is host-access gated and passes
  the workspace-path guard.
- Formula evaluation is bounded and cycle-safe; invalid input yields
  Excel error codes in cells, never a crashed workbook.

### Verification

`.dev/scripts/sheet-smoke.ts` exercises calculation, rules evaluation, and
xlsx round-trip; `bun run verify` gates unit tests, format, and UI
screenshots. Parity boxes flip only on end-to-end verification
(ADR-0022).

### Contract — architecture, calculation and xlsx

- Client: Univer (`@univerjs/presets` +
  `@univerjs/preset-sheets-core`, maintainer-approved stack)
  renders the grid in the `sheet` panel; tools register through
  the global toolbar, omnibar, context menus and keybindings,
  with a workbook list sidebar and a localStorage mirror. EN/CS/SK
  throughout.
- Server: all processing. Formula calculation
  (`packages/server/src/sheet-calc.ts` plus the function-library
  modules), `.xlsx` parsing/export via ExcelJS
  (`packages/server/src/sheet-xlsx.ts`), persistence in Postgres
  `sheet_workbooks` (per account, jsonb snapshot). The model is
  `plugins/sheet/functions/sheet-model.ts`, the Univer snapshot
  subset Dockflow persists (sheets, cellData with
  value/formula/style, merges, row/column dimensions, freeze
  panes), zod-validated at every boundary.
- API: `sheet.*` tRPC (list/get/create/update/delete, calculate,
  `evaluateRules`, importXlsx/exportXlsx, host-gated
  openFile/saveFile for workspace `.xlsx`, and the per-module
  catalogue/operation procedures). Every procedure is an MCP tool
  automatically (`dockflow_sheet_*`, ADR-0028), session-gated and
  scoped to the owning account; workspace file open/save is
  host-access gated and passes the workspace-path guard.
- Calculation is server-authoritative: arithmetic, comparison,
  concatenation and percent operators; cell and range refs
  including cross-sheet; dependency recursion with cycle
  detection; core plus criteria/lookup/text/date/statistical
  functions (SUMIF/S, COUNTIF/S, AVERAGEIF/S, MAXIFS/MINIFS,
  SUMPRODUCT, VLOOKUP/HLOOKUP/XLOOKUP, INDEX/MATCH/XMATCH, CHOOSE,
  IFS/SWITCH/IFNA/XOR, TEXTJOIN, LEFT/RIGHT/MID/FIND/SEARCH/
  SUBSTITUTE/REPLACE/REPT/EXACT/PROPER/VALUE, DATE/TIME/
  YEAR..SECOND/WEEKDAY/EDATE/EOMONTH/DAYS, MEDIAN/MODE/LARGE/
  SMALL/STDEV/VAR, ROUNDUP/DOWN/TRUNC/SIGN/EXP/LN/LOG/trig, IS*)
  and the extended library in
  [sheet-functions.md](sheet-functions.md), with Excel error codes
  per cell. Defined names (workbook/sheet-scoped) resolve in calc
  and xlsx; conditional formatting and data validation evaluate
  server-side through `sheet.evaluateRules`. Export writes
  server-computed cached results alongside formulas, so the UI,
  agents and exports agree. Formula evaluation is bounded and
  cycle-safe; invalid input yields Excel error codes in cells,
  never a crashed workbook.
- xlsx round-trip covers values (number/string/boolean/date),
  formulas with cached results, merges, column widths, row
  heights, hidden rows/columns/sheets, freeze panes and basic
  font/fill/alignment/number-format styles; CSV/TSV, templates,
  duplicate and statistics ride the same server pipeline. The
  module contracts (`sheet-*.md` in this directory, indexed in
  [README.md](README.md)) carry the exact per-module detail:
  calculation, functions, workbook file, cell styles, charts,
  tables, sort/filter, structure, view, what-if, audit and the
  rest.
- Workbook-level configuration (defined names, rules, styles,
  themes, page setup, view state) lives in the workbook model and
  round-trips through xlsx where the format carries it; panel
  behaviour follows the shell settings, theme registry and
  profile layers. There is no dedicated `sheet` namespace in
  `settings.yaml`.
- Verification: `.dev/scripts/sheet-smoke.ts` exercises
  calculation, rules evaluation and xlsx round-trip; unit tests
  cover the pure engines. A parity box flips only in the change
  that lands and verifies it, with the verification named inline
  (ADR-0022).

### Links

- Product: [PRD §5.12](../PRD.md); requirements:
  [sheet.md](sheet.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plan: [sheet-app](../plans/sheet-app.md) (future remainder and
  sequencing; the implemented contract is the Contract section
  above plus the module contracts)
- Module requirements: the `sheet-*.md` contracts in this
  directory (calculation, functions, workbook file, cell styles,
  charts, tables, sort/filter, structure, view, what-if, audit,
  and the rest), indexed in [README.md](README.md)
- Sibling contracts: [shell.md](shell.md), [slide.md](slide.md),
  [document.md](document.md)

## Parity checklist

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box checked + verified.** A box is checked only when the
> feature works end-to-end and has been verified against Excel behaviour
> (including file round-trip where applicable), not merely when UI exists.
> Implementation works through this list **top-down**; update boxes as each
> item lands. Do not skip ahead to lower sections while earlier items are
> unchecked without noting why.

## Architecture (maintainer rule)

- **All processing is server-side; the client is frontend only.**
- Sheet formula engine / calculation runs on the server.
- `.xlsx` (and other format) parsing and export run on the server.
- The client renders the grid, captures edits/commands, sends them to the
  server, and receives computed values / cell diffs back.
- No formula evaluation, file parsing, pivot calculation, Power Query
  transform, chart data computation, or print rendering logic in the client
  beyond display formatting of server-supplied values.
- Latency strategy:
  - Optimistic local echo of typed values/formatting so typing never waits
    on the network; server result reconciles/overwrites on arrival.
  - Debounced/batched sync of edits (coalesce rapid keystrokes, range edits,
    drag-fills into single server operations).
  - WebSocket push of computed diffs (changed cells, spill ranges, chart /
    pivot / conditional-format updates, collaborator edits and presence).
  - Viewport-windowed data transfer: server sends only visible rows/columns
    plus overscan; scrolling fetches further windows.
  - Server-side undo/redo stack per user/session so history survives reload.
  - Offline/queued edits replay in order on reconnect; conflicts resolved
    server-side with last-writer / OT-style rules surfaced to the user.

---

## File / Backstage

- [x] New blank workbook
- [x] New workbook from built-in templates (budget, calendar, invoice, etc.)
- [ ] New workbook from custom / user templates (.xltx/.xltm)
- [ ] Open .xlsx/.xlsm/.xlsb/.xls/.csv/.tsv/.txt/.ods/.xml/.html files (slice 1: .xlsx open/import verified by smoke)
- [ ] Open from recent files list (with pin/unpin, remove)
- [ ] Open from cloud storage / shared locations
- [x] Save (in place, preserving format)
- [x] Save As (new name/location/format) (slice 6: sheet.saveAs new saved workbook under new name, original untouched; format via exportXlsx/exportDelimited)
- [x] Save a Copy
- [ ] AutoSave toggle (cloud-backed workbooks)
- [ ] AutoRecover: periodic recovery snapshot + recover unsaved workbooks
- [ ] Recover previous versions / version history browse + restore
- [ ] Rename workbook in title bar
- [x] Workbook properties: title, author, tags, category, comments, status (slice 6: model + sidebar editor + xlsx core/app properties round-trip)
- [x] Custom document properties (text/number/date/yes-no) (slice 6: model + editor + server validation; kept in Dockflow, xlsx export does not write them — ExcelJS has no custom-properties writer)
- [x] Document statistics (sheets, cells used, etc.)
- [ ] Protect Workbook entry point (structure/windows, password)
- [ ] Encrypt with password (open password)
- [x] Mark as Final (read-only final status) (slice 6: final flag, server rejects updates until cleared via sheet.setFinal)
- [ ] Restrict access / information rights management hooks
- [ ] Add digital signature; view signatures
- [x] Inspect Document: remove personal info, hidden rows/cols/sheets, comments, metadata (slice 6: sheet.inspect report + removePersonalInfo transform)
- [x] Check Accessibility entry point (slice 6: sheet.accessibility — default sheet names, merged ranges, blank sheets, small text)
- [x] Check Compatibility (features unsupported in older Excel versions) (slice 6: sheet.compatibility — post-2007 functions, .xls row/column limits, sheet-name length)
- [ ] Share: invite people, copy link, permission levels (view/edit)
- [ ] Export to PDF
- [ ] Export to XPS / other fixed formats
- [ ] Export sheet/range as PDF with print settings
- [ ] Change file type on export (xlsx/xlsb/xls/ods/csv/pdf)
- [ ] Print backstage (preview, printer, copies, settings)
- [ ] Account / signed-in user display
- [ ] Options dialog (general, formulas, proofing, save, language, advanced, customize ribbon, quick access toolbar, add-ins, trust center)
- [ ] Trust Center: trusted locations/documents, macro settings, external content, privacy
- [ ] Close workbook (unsaved-changes prompt: save/don't save/cancel)
- [ ] Multiple workbooks open simultaneously, switch between them
- [ ] Workbook window management (arrange, split across monitors conceptually)
- [ ] Startup screen with recent/pinned/templates
- [ ] File associations / deep-link open by URL

## Home

### Clipboard

- [x] Cut (Ctrl+X) cells/ranges/objects (slice 9: sheet.cut moves range, overlap-safe; objects open)
- [x] Copy (Ctrl+C) cells/ranges/objects (slice 9: sheet.copy payload; objects open)
- [x] Paste (Ctrl+V) (slice 9: sheet.paste, relative references shift)
- [x] Paste Special dialog (all, formulas, values, formats, comments, validation, all using source theme, all except borders, column widths, formulas+number formats, values+number formats) (slice 9: all/formulas/values/formats/all-except-borders/formulas+number-formats/values+number-formats; comments/validation/theme/column-widths open)
- [x] Paste Special operations (add, subtract, multiply, divide) (slice 9)
- [x] Paste Special: skip blanks, transpose (slice 9)
- [ ] Paste options floating toolbar after paste (keep source formatting, match destination, values only, etc.)
- [ ] Paste as picture / linked picture
- [x] Paste link (formula link to source cells) (slice 9: absolute =Sheet!$A$1)
- [x] Format Painter (single use) (slice 9: style-only paste from Clipboard & fill)
- [ ] Format Painter (double-click lock for repeated use)
- [ ] Clipboard history pane (multiple copied items, paste any, clear all)
- [ ] Marching-ants copy marquee, Esc cancels
- [ ] Copy/paste across workbooks and to/from external apps (HTML/RTF/plain text/image)
- [ ] Cut/copy whole rows/columns; insert cut cells shifting destination

### Font

- [x] Font family picker (with recent fonts, theme fonts) (slice 11: catalogue picker in Format section; recent/theme fonts open)
- [x] Font size picker + custom size (slice 11)
- [x] Increase/decrease font size buttons (slice 11: fontSizeDelta)
- [x] Bold (Ctrl+B), Italic (Ctrl+I), Underline (Ctrl+U) (slice 11: Format section toggles; grid keybindings open)
- [x] Double underline, accounting underline variants (slice 11: single/double/single+double accounting)
- [x] Strikethrough (slice 11)
- [x] Superscript / subscript (slice 11: baseline)
- [x] Font color picker (theme colors, standard colors, custom color, recent colors) (slice 11: hex colour; theme/standard/recent galleries open)
- [x] Fill (background) color picker (theme/standard/custom/recent, no fill) (slice 11: hex + no fill; galleries open)
- [x] Borders menu: bottom/top/left/right, all, outside, thick box, double bottom, etc. (slice 11: presets incl. inside H/V)
- [x] Border line style and border color (slice 11: 13 styles + colour)
- [ ] Draw borders / draw border grid / erase border modes
- [x] More borders dialog (per-edge style/color, diagonal borders) (slice 11: per-edge + diagonal data path; dialog surface open)
- [ ] Format Cells dialog: Font tab (all effects, preview)
- [ ] Mixed formatting within a cell (rich text runs: per-character font/size/color/bold/italic)
- [x] Clear formats (keeps content) (slice 11)
- [ ] Theme-aware font/color resolution when theme changes

### Alignment

- [x] Horizontal align: left, center, right (slice 11)
- [x] Justify, distributed, fill, center across selection (slice 11: fill/centerContinuous stored + xlsx; Univer render of those two open)
- [x] Vertical align: top, middle, bottom (slice 11)
- [x] Justify/distributed vertical (slice 11: stored + xlsx; Univer render open)
- [x] Wrap text toggle (slice 11)
- [x] Shrink to fit (slice 11)
- [x] Merge & Center (slice 11)
- [x] Merge Across, Merge Cells, Unmerge Cells (slice 11)
- [x] Increase/decrease indent (slice 11)
- [x] Orientation: angle up/down, vertical text, rotate 90° up/down, custom angle (-90..90) (slice 11)
- [x] Text direction (left-to-right / right-to-left) (slice 11)
- [ ] Format Cells dialog: Alignment tab (all options)
- [x] Alignment applied to multi-cell selections and whole rows/columns (slice 11: ranges + whole row/column clamp to used extent)

### Number

- [x] Number format dropdown (General, Number, Currency, Accounting, Short/Long Date, Time, Percentage, Fraction, Scientific, Text, More) (slice 11: preset catalogue + custom pattern)
- [x] Accounting format with currency symbol picker (slice 11: USD/EUR accounting presets; full symbol picker open)
- [x] Percent style button (Ctrl+Shift+%) (slice 11: Percent button; keybinding open)
- [x] Comma style (thousands separator, 2 decimals) (slice 11)
- [x] Increase/decrease decimal places (slice 11: decimalsDelta)
- [x] Currency formats for all locales/currencies (slice 11: USD/EUR presets + custom pattern for any symbol; locale catalogue open)
- [x] Date formats (short, long, custom orderings, locale variants) (slice 11: short/long + custom pattern; locale variants open)
- [x] Time formats (12h/24h, AM/PM, elapsed [h]:mm:ss) (slice 11)
- [x] Fraction formats (up to 1/2/3 digits, halves/quarters/eighths/sixteenths/tenths/hundredths) (slice 11: 1/2-digit presets + preview; fixed-denominator variants open)
- [x] Scientific notation formats (slice 11)
- [x] Text format (numbers stored as text, leading zeros preserved) (slice 11: @ pattern)
- [x] Special formats (ZIP code, ZIP+4, phone number, SSN, locale specials) (slice 11: ZIP + phone presets; SSN/locale specials via custom pattern)
- [x] Negative number styles (minus, parentheses, red, red parentheses) (slice 11)
- [ ] Format Cells dialog: Number tab with sample preview
- [ ] General format auto-detection (numbers, dates, times, %, fractions, scientific entered as text)
- [ ] Numbers stored as text warning + convert to number
- [ ] 15-digit precision display, floating point behaviour matching Excel
- [x] Date system 1900 (incl. fictitious 1900-02-29) and 1904 date systems (slice 11: 1900 incl. serial-60 handling in preview; 1904 open)

### Styles

- [x] Conditional Formatting entry point (see dedicated section) (slice 3 Names & rules section; checked slice 12)
- [x] Format as Table gallery (light/medium/dark table styles) (slice 12: Light 1-21/Medium 1-28/Dark 1-11, header/total/banded rows+columns/first+last column/filter buttons; bound Table object with structured references is the Insert > Tables slice)
- [x] Custom table styles (create/modify/delete, banded row/col definitions) (slice 12: workbook tableStyles, applied by name with the same options)
- [x] Cell Styles gallery (Good/Bad/Neutral, input, calculation, check cell, linked cell, headings, titles, totals, accent styles, etc.) (slice 15: built-in catalogue + sidebar gallery with preview swatches; theme-driven recolouring open in Themes & Styles)
- [x] Apply/modify/duplicate/delete cell styles (slice 15: sheet.applyCellStyle/upsertCellStyle/duplicateCellStyle/deleteCellStyle; modify re-materialises onto assigned cells, delete keeps direct formatting, Normal delete-proof)
- [x] New cell style from selection (font, fill, border, number format, alignment, protection) (slice 15: sheet.cellStyleFromSelection captures slice-11 attributes; protection flags stored on the definition, enforcement in Protection section)
- [x] Merge styles from another workbook (slice 15: sheet.mergeCellStyles, explicit skip/overwrite/rename conflict policy with per-style report)
- [ ] PivotTable styles gallery + custom pivot styles
- [ ] Slicer styles, timeline styles, chart styles (see respective sections)

### Cells

- [x] Insert cells (shift right / shift down) (slice 10: sheet.insertCells, band-only shift + reference rewriting)
- [x] Insert rows / columns (single and multiple, at selection) (slice 10: sheet.insertRows/insertColumns by range)
- [x] Insert sheet (before/after, from template) (slice 10: sheet.insertSheet before/after; from-template open)
- [x] Delete cells (shift left / shift up) (slice 10: sheet.deleteCells)
- [x] Delete rows / columns (slice 10: sheet.deleteRows/deleteColumns, #REF! semantics)
- [x] Delete sheet (with confirm if data present) (slice 10: sheet.deleteSheet, references #REF!; confirm dialog open)
- [x] Clear All / Clear Formats / Clear Contents / Clear Comments / Clear Hyperlinks (slice 10: sheet.clearRange all/formats/contents; comments open — no comment model yet; hyperlinks removable since slice 15)
- [x] Row height dialog + AutoFit row height (double-click boundary) (slice 10: sheet.rowHeight pt + AutoFit estimate; double-click boundary open)
- [x] Column width dialog + AutoFit column width (slice 10: sheet.columnWidth units + AutoFit from longest line)
- [ ] Default column width setting
- [x] Hide/unhide rows, columns (slice 10: sheet.setHidden)
- [x] Hide/unhide sheet, very-hidden sheet state (slice 10: sheet.sheetHidden, last-visible guard, xlsx state round-trip)
- [x] Rename sheet (double-click tab, dialog) (slice 10: sheet.renameSheet, Excel name rules + prefix rewriting; double-click tab open)
- [x] Move or Copy sheet (within workbook, to new/other workbook, create copy) (slice 10: sheet.moveSheet/copySheet within workbook, self-refs follow copy; other-workbook open)
- [x] Sheet tab color (slice 10: sheet.sheetTabColor + xlsx tabColor round-trip)
- [ ] Protect sheet entry point (see Protection)
- [ ] Lock/unlock cells entry point
- [ ] Sheet tab navigation: scroll buttons, right-click sheet list, Ctrl+PageUp/PageDown
- [x] Insert/delete rows/columns updates formulas, references, charts, pivots, named ranges correctly (slice 10: formulas cross-sheet, defined names, merges, CF/DV/AutoFilter, freeze; charts/pivots open — no chart model yet)

### Editing

- [x] AutoSum (SUM) with smart range detection (slice 9: contiguous numbers above, else left)
- [x] AutoSum dropdown: Average, Count Numbers, Max, Min, More Functions (slice 9: AVERAGE/COUNT/MAX/MIN; More Functions is Insert Function slice 5)
- [x] Fill Down (Ctrl+D), Fill Right (Ctrl+R) (slice 9: sheet.fill with reference adjustment)
- [x] Fill Up, Fill Left (slice 9)
- [ ] Fill Across Sheets (all/contents/formats)
- [x] Series fill (linear, growth, date units, trend, step/stop values) (slice 9: linear/growth/date day-weekday-month-year, step + stop; trend open)
- [ ] Justify fill (redistribute text across width)
- [ ] Flash Fill (Ctrl+E) pattern extraction
- [ ] Fill handle drag: copy, series, months/weekdays, formulas, formatting only / without formatting options
- [ ] Clear (see Cells)
- [x] Sort & Filter entry points (see Data) (slice 8: Sort & filter sidebar section)
- [x] Find (Ctrl+F): find all/next, by value/formula/comment, match case/entire cell, within sheet/workbook, search by rows/columns, formats search (slice 7: sheet.find find-all values/formulas, match case, entire cell, sheet/workbook scope, rows/columns order, Excel wildcards; comment/format search open — no comment model yet)
- [x] Replace (Ctrl+H): replace/replace all, format replacement (slice 7: sheet.replace all/single-cell in values or formulas with type coercion; format replacement open)
- [x] Go To (Ctrl+G/F5): reference, named ranges (slice 7: sheet.goTo resolves A1, ranges, Sheet!A1, quoted sheet names, defined names)
- [x] Go To Special: comments, constants, formulas (number/text/logical/error), blanks, current region/array, objects, row/column differences, precedents/dependents, last cell, visible cells only, conditional formats, data validation (slice 7: sheet.goToSpecial constants/formulas type-filtered, blanks, current region, row/column differences, precedents/dependents, last cell, conditional-format and validation coverage; comments/objects/visible-only open)
- [ ] Select All (Ctrl+A, corner button; current region first press)
- [ ] Select row/column (header click, Shift+Space, Ctrl+Space)
- [ ] Select range by drag, Shift+click, Shift+arrows, Ctrl+Shift+arrows to edge
- [ ] Non-contiguous selection (Ctrl+click/drag)
- [ ] Name Box: show address, type reference/name to navigate, define name
- [ ] Formula bar: edit, expand/collapse, insert function (fx), cancel/enter buttons
- [ ] In-cell editing (F2, double-click), edit mode vs enter mode arrow behaviour
- [ ] AutoComplete for text entries in column
- [ ] Pick from drop-down list (Alt+Down) of column entries
- [ ] AutoCorrect (capitalisation, replace text as you type, exceptions)
- [ ] Undo (Ctrl+Z) multi-level with history dropdown
- [ ] Redo / Repeat (Ctrl+Y, F4 repeat last action)
- [ ] Enter data with Enter/Tab/Shift+Enter/Shift+Tab direction, Enter moves selection setting
- [ ] Alt+Enter line break in cell
- [ ] Ctrl+Enter fill selection with entry/formula
- [ ] Ctrl+; insert current date, Ctrl+Shift+; current time
- [ ] Data entry validation prompts while typing (see Data Validation)
- [ ] Drag-and-drop move/copy cells (edge drag, Ctrl for copy, Shift for insert)
- [ ] Right-click context menus (cell, row, column, sheet tab, object) matching Excel items
- [ ] Mini toolbar on selection/right-click (font, size, bold, fill, borders, alignment, merge, number format)

## Insert

### Tables

- [x] Insert Table (Ctrl+T/Ctrl+L) from selection, headers checkbox (slice 13: sheet.createTable, hasHeaders inserts Column1… row, blank/duplicate headers repaired, overlap/merged refused; Ctrl+T grid keybinding open)
- [x] Table name, resize table, convert to range (slice 13: rename rewrites structured refs workbook-wide, resize re-derives columns, convert keeps formatting/values)
- [x] Table style options: header row, total row, banded rows/columns, first/last column emphasis, filter buttons (slice 13: bound to the Table object, total-row toggle inserts/removes the row, slice-12 gallery styles)
- [x] Total row aggregate dropdown per column (sum, average, count, etc., custom formula) (slice 13: SUBTOTAL 101-110 structured formulas, label, custom)
- [x] Structured references (Table[Column], [@Column], [#Totals], [#Headers], [#All], [#Data], special item specifiers) (slice 13: calc expansion incl. [[#Data],[Col]], [Col1]:[Col2], [@[Col]], escaped names, unknown → #REF!)
- [x] Calculated columns (formula auto-fill, exceptions flagged) (slice 13: sheet.setCalculatedColumn fills data rows, differing cells reported as exceptions)
- [ ] Table auto-expansion when typing adjacent/below
- [x] Remove duplicates from table (slice 13: sheet.removeTableDuplicates by chosen/all columns, compacts + shrinks)
- [ ] Insert/delete table rows/columns from context menu
- [ ] Summarize with PivotTable from table
- [ ] Insert slicer for table
- [ ] Export table to SharePoint/external list concept (publish table)
- [ ] Table design tab contextual ribbon

### Illustrations

- [ ] Insert Pictures (file, stock images, online pictures)
- [ ] Insert Icons (icon library, recolor/resize)
- [ ] Insert 3D Models (rotate, pan, zoom views)
- [ ] SmartArt graphics (list, process, cycle, hierarchy, relationship, matrix, pyramid, picture) with text pane and layouts/styles
- [ ] Shapes: lines, rectangles, basic shapes, block arrows, equation shapes, flowchart, stars/banners, callouts
- [ ] Shape fill/outline/effects, shape styles gallery
- [ ] Edit shape points, change shape, merge shapes (union/combine/fragment/intersect/subtract)
- [ ] Text inside shapes, text box in shape formatting
- [ ] Screenshot insertion (available windows, screen clipping)
- [ ] Image formatting: crop (incl. crop to shape/aspect), compress, reset, corrections (brightness/contrast/sharpness), color (saturation/tone/recolor), artistic effects
- [ ] Remove background from picture
- [ ] Alt text for images/shapes/charts
- [ ] Arrange: bring forward/send backward/to front/to back, selection pane
- [ ] Align/distribute objects (left/center/right/top/middle/bottom, distribute horizontally/vertically)
- [ ] Group/ungroup objects, rotate/flip
- [ ] Object anchoring: move/size with cells options, print object toggle, locked
- [ ] Insert image in cell (place in cell, rich value image)
- [ ] Camera tool (linked picture of range)

### Charts (all types)

- [x] Recommended Charts (slice 18: shape heuristics + sidebar picker)
- [ ] Column: clustered, stacked, 100% stacked; 3-D variants (slice 18: clustered/stacked/100% done; 3-D + xlsx round-trip open)
- [ ] Bar: clustered, stacked, 100% stacked; 3-D variants (slice 18: clustered/stacked/100% done; 3-D open)
- [ ] Line: plain, stacked, 100% stacked, with markers variants; 3-D line (slice 18: plain/markers/stacked/100% done; 3-D open)
- [ ] Area: plain, stacked, 100% stacked; 3-D variants (slice 18: plain/stacked/100% done; 3-D open)
- [ ] Pie: pie, 3-D pie, pie of pie, bar of pie, doughnut (slice 18: pie + doughnut done; 3-D/pie-of-pie/bar-of-pie open)
- [ ] Scatter: scatter, scatter with smooth lines/markers, straight lines/markers (slice 18: scatter/lines/smooth types + markers; true XY axis pairing open)
- [ ] Bubble, 3-D bubble
- [ ] Stock: high-low-close, open-high-low-close, volume variants
- [ ] Surface: 3-D surface, wireframe, contour, wireframe contour
- [ ] Radar: radar, radar with markers, filled radar
- [ ] Treemap
- [ ] Sunburst
- [ ] Histogram, Pareto (sorted histogram + cumulative line) (slice: histogram/Pareto chart types with server-side Sturges bins, bin shares, Pareto cumulative share/line; bin-width/overflow settings + xlsx round-trip open)
- [ ] Box and Whisker
- [ ] Waterfall
- [ ] Funnel
- [ ] Map chart (filled map, region/country/state geography)
- [ ] Combo charts (column+line, secondary axis, custom combination dialog)
- [ ] PivotChart (see PivotTables/PivotCharts)
- [ ] Chart styles gallery, change colors (colorful/monochromatic palettes) (slice 18: colorful/monochromatic theme palettes + per-series colour; styles gallery open)
- [ ] Chart elements: title, axis titles, legend, data labels, data table, gridlines (major/minor), error bars, trendline (slice 18: title/axis titles/legend/labels/major gridlines/error bars/trendline; data table + minor gridlines open)
- [ ] Quick Layout gallery
- [x] Add/remove data series, select data dialog (range, series name/values, category labels) (slice 18: sidebar select-data + sheet.addChartSeries/removeChartSeries/setChartSeries)
- [x] Switch row/column data orientation (slice 18: sheet.switchChartRowColumn re-derives from source range)
- [ ] Change chart type (whole chart and per-series) (slice 18: whole-chart type change; per-series/combo open)
- [ ] Move chart (to new chart sheet, to object in sheet) (slice 18: anchor row/column/width/height adjustable; chart sheet + grid rendering open)
- [ ] Axis formatting: bounds, units, tick marks/labels, number format, log scale, date axis, text axis, reverse order, crosses (slice 18: bounds/major unit/log/reverse + nice ticks; tick marks/number format/date axis/crosses open)
- [ ] Data labels: value, category, series, percentage, leader lines, custom text, number format, position (slice 18: value/category/series/percent + position stored; leader-line rendering/custom text/number format open)
- [ ] Data points individual formatting, vary colors by point/slice (slice 18: pie/doughnut vary by point; per-point formatting open)
- [ ] Trendlines: linear, exponential, logarithmic, polynomial, power, moving average; equation + R² display, forecast forward/backward, intercept (slice 18: all six types + equation/R²/forecast; set-intercept open)
- [ ] Error bars: fixed, percentage, standard deviation/error, custom values, direction/end style (slice 18: fixed/percentage/SD/SE computed; custom values/direction/end style open)
- [ ] Up/down bars, high-low lines, drop lines, series lines
- [ ] Gap width / series overlap, explosion of pie slices, doughnut hole size/angle (slice 18: gap width/overlap/hole size/first-slice angle; slice explosion open)
- [ ] Chart area / plot area fill, border, effects
- [ ] 3-D rotation, perspective, depth, floor/walls formatting
- [ ] Format pane for every chart element (fill, line, effects, size & properties)
- [ ] Chart filters (show/hide series/categories from chart) (slice 18: series hidden flag honoured in computation; filter UI open)
- [x] Hidden/empty cell handling in charts (show hidden data, gaps vs zero vs span) (slice 18)
- [ ] Chart templates (.crtx save/apply)
- [ ] Alt text, chart title linked to cell (slice 18: title linked to cell done; alt text open)
- [ ] Animation on chart data change (where Excel does)
- [ ] Copy chart as image / paste into other apps preserving fidelity

### Sparklines

- [ ] Line sparklines
- [ ] Column sparklines
- [ ] Win/Loss sparklines
- [ ] Sparkline data range / location range editing, grouped editing
- [ ] High/low/first/last/negative/marker points toggles and colors
- [ ] Sparkline style gallery, marker color, line weight/color
- [ ] Axis options: automatic, same for all, custom min/max, date axis, reverse
- [ ] Hidden/empty cell handling for sparklines
- [ ] Clear sparklines / clear group
- [ ] Ungroup/regroup sparklines

### Filters, Slicers, Timelines

- [ ] Insert Slicer for table/pivot (multi-field)
- [ ] Slicer buttons, multi-select mode, clear filter
- [ ] Slicer settings: caption, hide items with no data, sort order, custom lists
- [ ] Slicer styles gallery + custom slicer styles
- [ ] Slicer columns count, button height/width, size/position
- [ ] Report connections (slicer controls multiple pivots/tables)
- [ ] Insert Timeline for pivot date fields
- [ ] Timeline levels (years/quarters/months/days), range selection drag
- [ ] Timeline styles, caption, scrollbar, selection label
- [ ] Timeline report connections

### Links

- [x] Insert hyperlink to existing file/web page (address, display text, screen tip) (slice 15: sheet.setHyperlink web/file, www. normalisation, dangerous schemes refused, xlsx round-trip)
- [x] Hyperlink to place in document (sheet/cell, defined name) (slice 15: quoted sheet names, bare refs, defined names validated; xlsx #Sheet!A1)
- [x] Hyperlink to new document (slice 15: newDocument kind; following creates a blank workbook under that name; xlsx exports as file link)
- [x] Hyperlink to e-mail address (subject) (slice 15: mailto with subject, xlsx round-trip)
- [x] Edit/remove hyperlink, open hyperlink (Ctrl+click) (slice 15: edit replaces intersecting link, remove keeps text, follow from sidebar list; Ctrl+click in Univer grid open)
- [x] HYPERLINK() function rendering and navigation (slice 15: evaluates to friendly name, listed + resolvable like inserted links; grid link styling of formula cells open)
- [ ] Auto-hyperlink detection for URLs/emails while typing (slice 15: sheet.detectHyperlinks converts existing URL/e-mail cells; typing-time grid detection open)
- [x] Follow hyperlink to external workbook cell (slice 15: Book.xlsx#Sheet!A1 and [Book.xlsx]Sheet!A1 resolve to external-workbook action; opening that file in Sheet open)

### Text

- [ ] Text Box (horizontal/vertical), draw text box
- [ ] Header & Footer insertion (see Page Layout/Printing)
- [ ] WordArt styles, text effects (shadow, reflection, glow, bevel, 3-D rotation, transform/warp)
- [ ] Signature Line insertion
- [ ] Object insertion (OLE embedded/linked objects, create from file, display as icon)
- [ ] Equation editor (structures: fraction, script, radical, integral, large operator, bracket, function, accent, limit/log, operator, matrix; symbols palette)
- [ ] Symbol insertion (see Symbols)
- [ ] Date/time field insertion in headers/footers
- [ ] Text box formatting: fill, outline, effects, internal margins, autofit, columns, text direction/alignment

### Symbols

- [x] Symbol dialog (font subsets, recently used, character code insert) (slice 15: subset catalogue, search by name/char/U+code, recently used per workbook, insert append/replace)
- [x] Special characters (copyright, trademark, paragraph, etc.) (slice 15: legal subset © ® ™ § ¶ † ‡)
- [x] Emoji insertion (Win+. equivalent picker) (slice 15: emoji subset in symbol picker)

## Draw

- [ ] Draw with touch/mouse toggle
- [ ] Pens: ballpoint pen, pencil, highlighter (color/thickness picker)
- [ ] Add pen, custom pen colors
- [ ] Eraser (stroke eraser, segment eraser)
- [ ] Lasso select ink
- [ ] Convert ink to shape (Ink to Shape)
- [ ] Convert ink to math equation (Ink to Math)
- [ ] Ink replay
- [ ] Ink annotations anchored to cells, move/resize ink objects
- [ ] Ink formatting (color, thickness) after drawing
- [ ] Ruler overlay for straight lines
- [ ] Draw and hold to snap shape (where applicable)
- [ ] Ink to text / handwriting recognition entry

## Page Layout

### Themes

- [x] Theme gallery, apply theme to workbook (slice 17: 24 built-in themes with swatch previews, apply recolours/refonts workbook)
- [x] Theme colors picker + custom theme colors (slice 17: 12 slots via shared colour picker, tint/shade steps resolvable server-side)
- [x] Theme fonts picker + custom theme fonts (slice 17: major/minor pair from font catalogue)
- [x] Theme effects picker (slice 17: Office/Subtle/Moderate/Intense effect style sets in theme part)
- [x] Save current theme (.thmx), browse for themes (slice 17: named custom themes on workbook, .thmx export/import server-side)
- [x] Theme applied consistently to cells, tables, charts, shapes, pivots (slice 17: slot/tint colours + major/minor fonts remap across cells, styles, rules, table styles, tab colours; theme part in xlsx themes charts/shapes/pivots in Excel — no drawing model yet)

### Page Setup

- [x] Margins presets (normal, wide, narrow) + custom margins dialog (slice 16: presets + custom inches, header/footer inside top/bottom validated, xlsx round-trip)
- [x] Orientation portrait/landscape (slice 16: sidebar Page group, xlsx round-trip)
- [x] Paper size (Letter, A4, Legal, Tabloid, etc.) (slice 16: 14-size catalogue with Excel codes, xlsx round-trip)
- [x] Print area set/clear (slice 16: multiple ranges each on own page, xlsx Print_Area defined name round-trip)
- [x] Print titles (repeat rows at top, repeat columns at left) (slice 16: set/clear per axis, xlsx round-trip)
- [x] Page breaks: insert/remove manual breaks, reset all breaks (slice 16: row breaks share slice-14 outline store, column breaks injected into sheet XML on export; both round-trip)
- [x] Background picture for sheet (screen only) (sheet.setBackgroundPicture: PNG/JPEG/GIF/BMP validated by magic bytes + 8 MiB cap, tiled preview + delete in Page Setup sidebar, copy-page-setup carries it, xlsx `<picture>`/media-part round-trip; Univer grid tiling open)
- [x] Print titles / headings toggle (row/col headings), gridlines print toggle (slice 16: printHeadings/printGridlines flags, xlsx round-trip)
- [x] Page Setup dialog: page, margins, header/footer, sheet tabs (slice 16: sidebar section with the four dialog groups)
- [x] Scaling: adjust to % normal size; fit to N pages wide x tall (slice 16: scale 10-400% or fit W×H with 0 = as many as needed, xlsx round-trip)
- [x] Page order (down then over / over then down) (slice 16, xlsx round-trip)
- [x] First page number setting (slice 16: blank = automatic, xlsx round-trip)
- [x] Header/footer content: page number, total pages, date, time, file path/name, sheet name, picture, font formatting, different first page, different odd/even (slice 16: odd/even/first strings in Excel code form, server renderer expands &P/&N/&D/&T/&F/&A/&Z/&L/&C/&R, picture reported + font codes preserved in storage and stripped in text render; xlsx round-trip)
- [x] Sheet properties: print gridlines/headings, black & white, draft quality, comments printing, cell errors display (slice 16: plus centre horizontally/vertically, xlsx round-trip)
- [x] Copy page setup to other sheets (group sheets behaviour) (slice 16: named sheets or all others, print area/titles/breaks copy too)

### Scale to Fit / Sheet Options

- [x] Width/height fit controls in ribbon (slice 16: fit width/height controls in Page setup sidebar section)
- [x] Scale percentage control (slice 16: scale % control switches out of fit mode)
- [x] Gridlines view toggle, headings view toggle (also View tab) (slice 16: stored per sheet + xlsx sheetView round-trip; Univer grid honouring them open)
- [ ] Arrange objects (bring/send, selection pane, align, group, rotate) — Page Layout group

## Formulas

### Function Library (by category)

Slice 5 landed broad coverage across Math & Trig, Statistical, Text, Date & Time, Lookup, Financial, Engineering, Information and Database categories (.agents/requirements/sheet-functions.md); boxes below stay open until each full category list is complete (distributions/tests, securities, cube/web, dynamic-array spill and LAMBDA remain).

- [x] Insert Function dialog (search, category browse, argument help) (slice 5: sidebar section, catalogue search/category, signature+description, insert into cell; sheet.functionCatalogue auto-MCP)
- [ ] AutoSum / Recently Used / Financial / Logical / Text / Date & Time / Lookup & Reference / Math & Trig / More Functions menus
- [ ] Function argument dialog (per-argument inputs, live result, help link)
- [ ] Formula AutoComplete (function names, defined names, structured references, argument tooltips)
- [ ] Math & Trig: SUM, SUMIF, SUMIFS, SUMPRODUCT, SUBTOTAL, AGGREGATE, PRODUCT, SUMSQ, SUMX2MY2, SUMX2PY2, SUMXMY2
- [ ] Math & Trig: ROUND, ROUNDUP, ROUNDDOWN, MROUND, CEILING/CEILING.MATH/CEILING.PRECISE, FLOOR/FLOOR.MATH/FLOOR.PRECISE, INT, TRUNC, EVEN, ODD, MOD, QUOTIENT, GCD, LCM, FACT, FACTDOUBLE, COMBIN, COMBINA, PERMUT, PERMUTATIONA, MULTINOMIAL, SERIESSUM
- [ ] Math & Trig: ABS, SIGN, SQRT, SQRTPI, POWER, EXP, LN, LOG, LOG10, PI, RAND, RANDBETWEEN, RANDARRAY
- [ ] Math & Trig: SIN, COS, TAN, ASIN, ACOS, ATAN, ATAN2, SINH, COSH, TANH, ASINH, ACOSH, ATANH, SEC, CSC, COT, SECH, CSCH, COTH, DEGREES, RADIANS
- [ ] Math & Trig: MDETERM, MINVERSE, MMULT, MUNIT, ROMAN, ARABIC, BASE, DECIMAL
- [ ] Statistical: AVERAGE, AVERAGEA, AVERAGEIF, AVERAGEIFS, MEDIAN, MODE.SNGL, MODE.MULT, GEOMEAN, HARMEAN, TRIMMEAN
- [ ] Statistical: COUNT, COUNTA, COUNTBLANK, COUNTIF, COUNTIFS, MAX, MAXA, MAXIFS, MIN, MINA, MINIFS, LARGE, SMALL, RANK.EQ, RANK.AVG, PERCENTRANK.INC/EXC, PERCENTILE.INC/EXC, QUARTILE.INC/EXC
- [ ] Statistical: STDEV.S/P, STDEVA/STDEVPA, VAR.S/P, VARA/VARPA, DEVSQ, AVEDEV, SKEW, SKEW.P, KURT
- [ ] Statistical: CORREL, COVARIANCE.S/P, PEARSON, RSQ, SLOPE, INTERCEPT, STEYX, FORECAST/FORECAST.LINEAR, TREND, GROWTH, LINEST, LOGEST
- [ ] Statistical distributions: NORM.DIST/S.DIST/INV/S.INV, T.DIST/2T/RT/INV/INV.2T, F.DIST/RT/INV/INV.RT, CHISQ.DIST/RT/INV/INV.RT, BETA.DIST/INV, GAMMA.DIST/INV, GAMMALN/PRECISE, EXPON.DIST, WEIBULL.DIST, LOGNORM.DIST/INV, BINOM.DIST/RANGE/INV, NEGBINOM.DIST, POISSON.DIST, HYPGEOM.DIST, CONFIDENCE.NORM/T
- [ ] Statistical tests: T.TEST, F.TEST, CHISQ.TEST, Z.TEST, PROB, FREQUENCY, PERMUT (see Math)
- [ ] Logical: IF, IFS, IFERROR, IFNA, AND, OR, XOR, NOT, TRUE, FALSE, SWITCH, LET (see LAMBDA section)
- [ ] Text: CONCAT, CONCATENATE, TEXTJOIN, TEXT, TEXTBEFORE, TEXTAFTER, TEXTSPLIT, VALUE, NUMBERVALUE, DOLLAR, FIXED
- [ ] Text: LEFT, RIGHT, MID, LEN, FIND, SEARCH, SUBSTITUTE, REPLACE, REPT, TRIM, CLEAN, EXACT
- [ ] Text: UPPER, LOWER, PROPER, CHAR, CODE, UNICHAR, UNICODE, T, BAHTTEXT, ARRAYTOTEXT, VALUETOTEXT
- [ ] Text: REGEXTEST, REGEXEXTRACT, REGEXREPLACE
- [ ] Date & Time: TODAY, NOW, DATE, TIME, DATEVALUE, TIMEVALUE, YEAR, MONTH, DAY, HOUR, MINUTE, SECOND, WEEKDAY, WEEKNUM, ISOWEEKNUM
- [ ] Date & Time: EDATE, EOMONTH, DATEDIF, YEARFRAC, DAYS, DAYS360, NETWORKDAYS/INTL, WORKDAY/INTL
- [ ] Lookup & Reference: VLOOKUP, HLOOKUP, XLOOKUP, INDEX, MATCH, XMATCH, LOOKUP (vector/array), CHOOSE, CHOOSECOLS, CHOOSEROWS
- [ ] Lookup & Reference: OFFSET, INDIRECT, ADDRESS, ROW, COLUMN, ROWS, COLUMNS, AREAS, FORMULATEXT, GETPIVOTDATA, HYPERLINK, TRANSPOSE
- [ ] Lookup & Reference (dynamic): FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY, TAKE, DROP, EXPAND, HSTACK, VSTACK, TOCOL, TOROW, WRAPCOLS, WRAPROWS
- [ ] Financial: PV, FV, PMT, IPMT, PPMT, NPER, RATE, NPV, XNPV, IRR, XIRR, MIRR, CUMIPMT, CUMPRINC, EFFECT, NOMINAL, DOLLARDE, DOLLARFR
- [ ] Financial depreciation: DB, DDB, SLN, SYD, VDB, AMORDEGRC, AMORLINC
- [ ] Financial securities: PRICE, YIELD, PRICEDISC, YIELDDISC, PRICEMAT, YIELDMAT, ACCRINT, ACCRINTM, COUPDAYBS, COUPDAYS, COUPDAYSNC, COUPNCD, COUPNUM, COUPPCD, DISC, INTRATE, RECEIVED, DURATION, MDURATION, TBILLEQ, TBILLPRICE, TBILLYIELD, FVSCHEDULE
- [ ] Engineering: BIN2DEC/HEX/OCT, DEC2BIN/HEX/OCT, HEX2BIN/DEC/OCT, OCT2BIN/DEC/HEX
- [ ] Engineering: BITAND, BITOR, BITXOR, BITLSHIFT, BITRSHIFT, COMPLEX, IMAGINARY, IMREAL, IMABS, IMARGUMENT, IMCONJUGATE, IMCOS/COSH, IMSIN/SINH, IMTAN, IMEXP, IMLN, IMLOG10, IMLOG2, IMPOWER, IMSQRT, IMSUM, IMPRODUCT, IMDIV, IMSUB, IMSEC, IMCSC, IMCOT, IMSECH, IMCSCH, IMCOTH
- [ ] Engineering: CONVERT, DELTA, GESTEP, ERF/ERF.PRECISE, ERFC/ERFC.PRECISE, BESSELI/J/K/Y
- [ ] Information: CELL, INFO, ISBLANK, ISERR, ISERROR, ISEVEN, ISODD, ISFORMULA, ISLOGICAL, ISNA, ISNONTEXT, ISNUMBER, ISREF, ISTEXT, TYPE, ERROR.TYPE, NA, SHEET, SHEETS
- [ ] Database: DAVERAGE, DCOUNT, DCOUNTA, DGET, DMAX, DMIN, DPRODUCT, DSTDEV, DSTDEVP, DSUM, DVAR, DVARP
- [ ] Web: ENCODEURL, FILTERXML, WEBSERVICE
- [ ] Cube: CUBEKPIMEMBER, CUBEMEMBER, CUBEMEMBERPROPERTY, CUBERANKEDMEMBER, CUBESET, CUBESETCOUNT, CUBEVALUE — partial 2026-12-29: `parseCubeCall` in `plugins/sheet/functions/sheet-data-model.ts` on branch `agent/annie-even-82-86` (connection/member/caption split, argument-count and unknown-function refusal, unit-tested); execution against the data model landed 2026-12-30 (`evaluateCubeCall` in `plugins/sheet/functions/sheet-cube.ts`: all seven functions, member/set resolution, CUBEVALUE filter context, CUBESET sort orders incl. by-measure, named refusals; KPI goal/status/trend refuse — no KPI model), external OLAP/MDX execution remains
- [ ] Compatibility functions retained (BETADIST, BINOMDIST, CHIDIST, CONFIDENCE, COVAR, CRITBINOM, EXPONDIST, FDIST, FTEST, GAMMADIST, GAMMAINV, HYPGEOMDIST, LOGINV, LOGNORMDIST, MODE, NEGBINOMDIST, NORMDIST, NORMSDIST, NORMINV, NORMSINV, PERCENTILE, PERCENTRANK, POISSON, QUARTILE, RANK, STDEV, STDEVP, TDIST, TINV, TTEST, VAR, VARP, WEIBULL, ZTEST, CHISQDIST etc.)
- [ ] Array constants in formulas ({1,2;3,4}), implicit intersection @ operator
- [ ] Spill range reference operator (#), spill errors
- [ ] Structured/table references inside formulas (see Tables)
- [ ] 3-D references (Sheet1:Sheet3!A1) and their function restrictions
- [ ] External workbook references ([Book.xlsx]Sheet!A1), update/refresh behaviour
- [ ] Reference styles: A1 and R1C1 toggle
- [ ] Relative/absolute/mixed references, F4 cycling while editing
- [ ] Operators: arithmetic, comparison, concatenation &, percent %, exponent ^, unary minus precedence matching Excel
- [ ] Operator precedence and parentheses exactly as Excel
- [ ] Implicit type coercion rules (text/number/bool/date) matching Excel

### Dynamic Arrays & LAMBDA

- [ ] Dynamic array spill behaviour (results spill into adjacent empty cells)
- [ ] #SPILL! when spill range blocked, spill range outline/selection
- [ ] FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY (see Lookup)
- [ ] LET (named variables in formula, scoped)
- [ ] LAMBDA (define, call inline, store as defined name for reuse)
- [ ] LAMBDA helper functions: MAP, REDUCE, SCAN, BYROW, BYCOL, MAKEARRAY, ISOMITTED
- [ ] Recursion in LAMBDA with depth limits matching Excel
- [ ] LAMBDA parameter optionals/defaults, argument count errors (#CALC!)
- [ ] Advanced formula environment / name manager editing of LAMBDA functions
- [ ] IMAGE function (image in cell from URL, alt text, sizing modes)
- [ ] FIELDVALUE / rich data types (Stocks, Geography linked data types, field extraction, cards)
- [ ] STOCKHISTORY function
- [ ] TRANSLATE, DETECTLANGUAGE functions
- [ ] CHECKBOX rich value / in-cell checkbox

### Defined Names

- [x] Name Manager dialog (list, filter scope, edit, delete, refers-to editing) (slice 4: sidebar Name Manager)
- [x] Define Name dialog (name, scope workbook/sheet, comment, refers to) (slice 4)
- [ ] Create names from selection (top row, left column, bottom row, right column) (slice 4: top row done)
- [ ] Use in Formula menu (paste name into formula)
- [x] Name rules validation (characters, length 255, not cell-reference-like) (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] Sheet-scoped vs workbook-scoped name resolution/shadowing (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] Names for constants, formulas, ranges, tables, print areas/titles (built-in names) (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] Hidden names, name comments (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [ ] Named ranges navigate via Name Box / Go To
- [ ] Name errors (#NAME?) and repair when sheet/range deleted
- [ ] Names survive copy/move sheet, workbook copy

### Formula Auditing

- [x] Trace Precedents (arrows, levels, external references icon) (slice 18: server trace with levels, cross-sheet + defined-name resolution, range expansion capped; sidebar list, grid arrows open)
- [x] Trace Dependents (slice 18: reverse dependency graph, levels, sidebar list)
- [x] Remove arrows (all / precedents / dependents) (slice 18: clears sidebar trace/evaluate state)
- [x] Show Formulas toggle (Ctrl+`) (slice 18: per-sheet showFormulas persisted + sidebar toggle; Univer grid honouring it open)
- [x] Error Checking dialog (step through, help, show calculation steps, ignore, edit) (slice 18: sidebar findings list, click sets audit ref, Evaluate shows steps; ignore/edit-in-place open)
- [ ] Error checking rules options (inconsistent formula, unlock cells containing formulas, empty cell refs, number as text, etc.)
- [ ] Trace Error (precedent arrows to error source)
- [x] Circular reference detection, status bar indicator, iteration settings (slice 18: cycle detection with path in error check; status-bar indicator + iteration settings open in Calculation)
- [x] Evaluate Formula dialog (step in/out, restart, evaluate subexpressions) (slice 18: subexpression steps with live values in sidebar)
- [x] Watch Window (add watches, value/formula/address live update, dockable) (slice 18: workbook watches persisted, sidebar list with sheet/ref/formula/value; dockable window open)
- [ ] Formula view column width auto-adjust behaviour
- [ ] In-cell error indicator (green triangle) + smart tag options
- [x] Formula consistency / inconsistent formula in region detection (slice 18: relative-pattern majority per column in error check, plus number-as-text and empty-reference findings)

### Calculation

- [x] Calculation options: Automatic, Automatic Except Data Tables, Manual (slice 19: workbook.calculation persisted + sidebar select + xlsx calcPr; manual keeps stored values stale on auto recalc, auto-except skips TABLE cells)
- [x] Calculate Now (F9), Calculate Sheet (Shift+F9), force full recalc (Ctrl+Alt+F9) (slice 19: sheet.calculateNow/calculateSheet/calculateFull + sidebar buttons; keybindings open)
- [x] Iterative calculation settings (enable, max iterations, max change) (slice 19: circular formulas iterate from stored values to fixed point, convergence + passes reported, xlsx iterate/iterateCount/iterateDelta)
- [x] Volatile functions recalc semantics (NOW, TODAY, RAND, OFFSET, INDIRECT, CELL, INFO, etc.) (slice 19: volatile detection per formula, always dirty, re-rolled every pass; OFFSET/INDIRECT/CELL/INFO evaluation itself in Function Library)
- [x] Dependency tree / calc chain ordering, dirty-cell tracking (slice 19: topological order + levels from direct precedents, dirty = stored vs computed, status report drives Calculate indicator)
- [ ] Multi-threaded calculation (server-side parallel calc) (slice 19: dependency levels reported as the parallel unit; worker-pool evaluation open)
- [x] Precision as displayed option (slice 19: results round to number-format decimals before dependents consume them, percent patterns scale)
- [x] 1904 date system option (slice 19: 1,462-day epoch shift in DATE/TODAY/NOW/YEAR…/EDATE/EOMONTH + xlsx workbookPr date1904 round-trip)
- [x] Data Table (What-If) recalculation integration (slice 20: Data Table writes real =TABLE(row,column) body formulas; slice 19 Automatic Except Data Tables skips them on auto recalc)
- [x] Calculation progress / cancel for long calcs (slice 19: engine progress callback per cell + AbortSignal between cells, stats report; streaming progress to panel open)
- [ ] Spill/dynamic array calc in dependency order
- [x] External link calculation update prompts (automatic/manual/never) (slice 19: externalLinkUpdate setting + [Book] reference detection + prompt decision in status; live link refresh in Queries & Connections)

## Data

### Get & Transform (Power Query)

- [ ] Get Data menu: from file (workbook, text/CSV, XML, JSON, PDF, folder)
- [ ] Get Data from database (SQL Server, Access, Analysis Services, Oracle, MySQL, PostgreSQL, etc.)
- [ ] Get Data from Azure / cloud services
- [ ] Get Data from online services (SharePoint list, OData feed, web, etc.)
- [ ] From Table/Range, From Picture (data from picture/OCR)
- [ ] Legacy wizards (from text, from web, from SQL, MS Query, Data Connection Wizard)
- [ ] Power Query Editor window (queries pane, ribbon, formula bar, step list, data preview)
- [ ] M language formula editing, advanced editor
- [ ] Applied steps list: add/delete/reorder/rename steps, step properties
- [ ] Choose columns, remove columns, remove other columns
- [ ] Keep/remove rows (top, bottom, range, duplicates, blank rows, errors)
- [ ] Filter rows (equals, contains, begins/ends with, greater/less, custom, date/time filters)
- [ ] Sort ascending/descending, multi-column sort
- [ ] Split column by delimiter / number of characters / positions / case / digit transitions
- [ ] Merge columns, extract text (length, first/last chars, range, text before/after delimiter)
- [ ] Format text: lowercase, uppercase, capitalize each word, trim, clean, add prefix/suffix
- [ ] Replace values / replace errors
- [ ] Fill down / fill up
- [ ] Pivot column, unpivot columns / unpivot other / unpivot selected
- [ ] Transpose, reverse rows, count rows
- [ ] Group By (basic/advanced, aggregations, all rows)
- [ ] Merge queries (join kinds: left/right/full outer, inner, left/right anti, fuzzy matching options)
- [ ] Append queries (two / three or more)
- [ ] Data type detection/change (text, decimal, whole number, date, time, datetime, duration, logical, binary, percentage, currency, any)
- [ ] Locale-aware type conversion
- [ ] Add column: custom column (M formula), conditional column, index column, duplicate column, examples column (column from examples)
- [ ] Date/time transforms (date only, year, month, day, week, quarter, day of week/year, start/end of month/quarter/year, age, subtract dates, combine date+time)
- [ ] Number transforms (round, absolute, power, sqrt, log, sign, modulo, integer divide, percentage of, scientific)
- [ ] Statistics column ops (sum, min, max, median, average, standard deviation, count values/distinct)
- [ ] Text transforms (length, extract, parse XML/JSON)
- [ ] Structured column expand (list, record, table columns)
- [ ] Parameters (create/manage, parameter queries, type/allowed values)
- [ ] Custom functions (create from query, invoke custom function)
- [ ] Query dependencies view
- [ ] Data profiling: column quality, column distribution, column profile (value distribution, statistics) — partial: pure engine `plugins/sheet/functions/sheet-data-profile.ts` (valid/error/empty quality counts+shares, ranked value distribution with cap+other total, distinct/unique, type counts, numeric sum/min/max/average/median/sample-deviation and text-length statistics, table profiling over ragged rows, unit-tested); profiling pane remains
- [ ] Query settings: name, description, load destinations (table, pivot, chart, connection only, data model)
- [ ] Close & Load / Close & Load To
- [ ] Refresh query / refresh all, background refresh, refresh on open, refresh every N minutes
- [ ] Query properties: enable fast data load, privacy levels, formula firewall handling
- [ ] Data source settings: credentials, permission levels, clear permissions
- [ ] Combine files from folder (sample file transform)
- [ ] Web connector: from web page tables, web API (JSON), headers
- [ ] PDF connector: tables/pages extraction
- [ ] Error handling: keep errors, remove errors, replace errors, error rows inspection
- [ ] Query folding indicators / native query view where supported
- [ ] Incremental refresh / query diagnostics concept (where Excel exposes)
- [ ] Duplicate/reference query, move query to group, query groups

### Queries & Connections

- [ ] Queries & Connections pane (queries tab, connections tab)
- [ ] Workbook connections list, connection properties dialog
- [ ] Refresh All (Ctrl+Alt+F5), refresh single connection
- [ ] Connection properties: name, description, refresh control, usage (where used), definition (connection string, command text/type)
- [ ] External data range properties (refresh, layout preservation, fill formulas down)
- [ ] Edit Links dialog (source, type, update, open source, change source, break link, startup prompt)
- [ ] Existing connections browser (connection files .odc, tables in workbook)
- [ ] Data model connections (Power Pivot) — see Pivot section
- [ ] OLAP connections, cube functions refresh
- [ ] Text/CSV import wizard (delimited/fixed width, column types, text qualifier)
- [ ] XML import/export maps (XML Source pane, map elements to cells, import/export XML data, map properties)

### Sort & Filter

- [x] Sort A→Z, Z→A (text, numbers, dates, colors) (slice 8: sheet.sort, Excel ordering numbers<text<logical<error, blanks last both directions)
- [x] Custom Sort dialog: multiple levels, sort by values/cell color/font color/cell icon, order lists (weekdays, months, custom) (slice 8: levels + colour + weekday/month/user lists via procedure, panel single-level; cell icon open)
- [x] Sort options: case sensitive, orientation top-to-bottom/left-to-right, has headers (slice 8)
- [ ] Custom lists management (create from cells, type entries, delete) (slice 8: workbook.customLists model + sort use; management UI open)
- [x] AutoFilter toggle (Ctrl+Shift+L) (slice 8: sheet.autoFilter over a range; keybinding open)
- [ ] Filter dropdown: sort options, clear filter, filter by color/icon, text/number/date filters (equals, contains, begins with, between, top 10, above/below average, blanks) (slice 8: criteria engine covers values/text/number/top10/average/blanks/cell-colour via sheet.applyFilter; dropdown UI partial — sidebar contains filter)
- [ ] Search box in filter dropdown, select all / checkbox value list (incl. grouped dates)
- [ ] Filter by selection / cell value (right-click)
- [x] Advanced Filter (list range, criteria range, copy to location, unique records only) (slice 8: sheet.advancedFilter, OR rows/AND columns, operators, wildcards)
- [x] Clear filter (all / per column), Reapply filter (slice 8: sheet.clearFilter + reapply on criteria change)
- [x] Filter state persistence in file, hidden rows from filtering (slice 8: autoFilter on worksheet model, rowData.hd; xlsx autoFilter round-trip open)
- [x] SUBTOTAL/AGGREGATE ignore filtered rows correctly (slice 14: calc ignores filter-hidden rows for SUBTOTAL, 10x codes also manually hidden, nested SUBTOTAL/AGGREGATE cells ignored, AGGREGATE options table)
- [ ] Sort warning: expand selection vs continue with current selection; sort with merged cells handling

### Data Tools

- [x] Text to Columns wizard (delimited/fixed width, delimiters incl. other, text qualifier, column data formats, destination) (slice 8: sheet.textToColumns; panel delimiter entry)
- [x] Flash Fill (also Home) from Data tab (slice 20: sheet.flashFill infers extract-between-delimiters/word/case/prefix/suffix from examples, unmatched rows reported not guessed; sidebar section)
- [x] Remove Duplicates dialog (column selection, headers) (slice 8: sheet.removeDuplicates; panel all-columns)
- [ ] Data Validation entry (see dedicated section)
- [x] Consolidate dialog (function, references, top/left labels, create links) (slice 20: sheet.consolidate sum/average/count/max/min/product/stdDev/var, label or position keys, create-links writes SUM-style formulas)
- [x] What-If Analysis: Scenario Manager (add/edit/delete/show/merge scenarios, summary/pivot report, changing cells) (slice 20: workbook.scenarios persisted, upsert/delete/show/merge with rename-on-collision, summary report sheet; pivot report open)
- [x] What-If: Goal Seek (set cell, to value, by changing cell) (slice 20: sheet.goalSeek secant solver, found/not-found reported honestly, dependents recalculated)
- [x] What-If: Data Table (row/column input cells, one/two variable) (slice 20: sheet.dataTable one-var row/column + two-var grid, Excel layout with =TABLE formulas)
- [x] Forecast Sheet (see Forecast) (slice 21)
- [ ] Relationships (data model table relationships manage dialog) — partial 2026-12-29: data-model engine `plugins/sheet/functions/sheet-data-model.ts` (many-to-one relationships, active/inactive, cross-filter direction, one active relationship per pair, active-cycle refusal, directed filter-propagation paths, unit-tested); manage dialog remains
- [ ] Manage Data Model (Power Pivot window: diagram view, data view, measures, KPIs, hierarchies, perspectives, calculated columns, DAX formula bar) — partial 2026-12-29: model + validation engine `plugins/sheet/functions/sheet-data-model.ts` (defensive normalise, named validation errors, unit-tested); Power Pivot window remains
- [ ] DAX measure creation/editing, check formula — partial 2026-12-29: measure model with DAX reference-integrity check in `plugins/sheet/functions/sheet-data-model.ts` (unknown table/column, empty/unbalanced expression, name collisions, unit-tested); editing UI remains; DAX evaluation (`evaluateDax`: aggregations, DIVIDE/IF, CALCULATE + ALL, measure refs, filter propagation, named refusals) on branch `agent/annie-even-82-86`, unit-tested
- [ ] Calculated columns in data model — partial 2026-12-29: calculated-column model with the same DAX reference check in `plugins/sheet/functions/sheet-data-model.ts`, unit-tested; materialisation landed 2026-12-30 (`materializeCalculatedColumns`: row-context DAX with RELATED, dependency order, cycle refusal, measures/filters read calculated columns; aggregations/CALCULATE/measure refs in a calculated column refuse by name), editing UI remains
- [ ] Manage measures dialog — partial 2026-12-29: measures registry model in `plugins/sheet/functions/sheet-data-model.ts`, unit-tested; dialog remains
- [ ] CUBE functions against data model/OLAP (see Formulas) — call parsing landed (`parseCubeCall`); execution against the data model landed 2026-12-30 (`evaluateCubeCall` in `plugins/sheet/functions/sheet-cube.ts`, unit-tested), external OLAP/MDX remains

### Forecast

- [x] Create Forecast Sheet dialog (options: start/end, confidence interval, seasonality detect/manual, timeline/value ranges, fill missing points, aggregate duplicates, chart type line/column) (slice 21: sidebar section, server preview with SVG chart, seasonality detect/none/manual 4/7/12, interpolation/zeros completion, average/sum/median/max/min/count aggregation)
- [x] FORECAST.ETS, FORECAST.ETS.CONFINT, FORECAST.ETS.SEASONALITY, FORECAST.ETS.STAT functions (slice 21: additive Holt-Winters, SSE-fitted alpha/beta/gamma, Excel argument order + aggregation/completion codes, STAT types 1-8, fit cache so per-row formulas don't refit)
- [x] Forecast table + chart generation on new sheet (slice 21: Timeline/Actual/Forecast/Lower/Upper table with live FORECAST.ETS formulas referencing source ranges, chart object persisted in worksheet charts model + sidebar line/column preview; grid-embedded chart rendering is Charts-section work)

### Outline

- [x] Group rows/columns (outline levels, +/- buttons, level buttons 1-8) (slice 14: levels 1-7 rows+columns, sidebar group list with collapse/expand + level buttons; grid-gutter +/- rendering open — Univer surface)
- [x] Ungroup (slice 14: sheet.ungroupRange lowers levels, stale collapse state pruned)
- [x] Auto Outline (from formulas/summary rows) (slice 14: sheet.autoOutline groups blocks aggregated by SUM/AVERAGE/SUBTOTAL/… summary formulas, nested summaries nest)
- [x] Subtotal dialog (at each change in, use function, add subtotal to, replace, page break between groups, summary below data) (slice 14: sheet.applySubtotals, SUBTOTAL(10x) rows + grand total, detail level 2 / subtotal level 1 outline, replace, row page breaks, summary below/above)
- [x] Remove subtotals (slice 14: sheet.removeSubtotals recognises SUBTOTAL+Total rows incl. xlsx round-tripped, removes outline/breaks)
- [x] Show/hide detail, outline symbols toggle (slice 14: collapse/expand per group + show-to-level, showSymbols setting stored/reported; gutter symbol rendering open)
- [x] Outline settings (summary rows below/right) (slice 14: summaryBelow/summaryRight/showSymbols settings, xlsx outlineProperties + outlineLevel + rowBreaks round-trip)

## Review

- [ ] Proofing: Spelling check (F7) dialog, suggestions, ignore/add to dictionary, options (ignore uppercase, numbers, URLs)
- [ ] Thesaurus pane
- [x] Workbook Statistics (sheets, cells with data, tables, pivots, formulas, etc.) (slice 22: sheet.workbookStatistics — sheets/hidden, cells, formulas, numbers/text/booleans/errors, words, merged, tables, charts, hyperlinks, validations, conditional formats, defined names, comments/notes; sidebar grid)
- [x] Check Accessibility pane (errors/warnings/tips, fix actions, alt text, reading order) (slice 22: sheet.reviewAccessibility — existing checker + chart-missing-alt-text + reading order, sidebar findings by severity, setChartAltText fix; grid fix actions open)
- [ ] Smart Lookup / Insights pane (definitions, web search) concept
- [ ] Translate pane (selection/sheet translation, languages)
- [ ] Language settings (proofing languages, display language)
- [x] New Comment (threaded comments): add, reply, resolve/reopen, edit, delete, @mention (slice 22: threaded comments model + add/reply/edit/delete/resolve/reopen, @mentions parsed, sidebar pane; grid popups open — Univer surface)
- [x] Notes (legacy comments): add/edit/delete, show/hide, author display, formatting (slice 22: notes model + add/edit/delete, show/hide, author, size; sidebar pane, grid rendering open)
- [x] Show Comments pane (all threads, navigate) (slice 22: sidebar comments pane listing all threads with sheet!ref, resolved state)
- [x] Previous/Next comment navigation (slice 22: sheet.commentNavigation wraps in sheet/row-major order, sidebar Previous/Next highlights current; grid jump open)
- [x] Show/hide comments/notes on sheet, comment indicators (slice 22: review settings showComments/showNotes/showIndicators persisted + sidebar toggles; grid indicator rendering open)
- [x] Convert notes to threaded comments (slice 22: sheet.convertNotesToComments one or all)
- [ ] Ink annotations review (see Draw)
- [ ] Protect Sheet / Protect Workbook entry points (see Protection)
- [ ] Allow Edit Ranges (see Protection)
- [ ] Unshare Workbook / track changes legacy (highlight changes, accept/reject changes) where applicable
- [ ] Compare files / spreadsheet compare concept (Inquire: workbook analysis, cell relationships, compare workbooks, clean excess formatting)
- [ ] Restrict editing / IRM permissions pane
- [ ] Hide ink, comment print settings
- [ ] Comments in co-authoring with presence (see Collaboration)

## View

### Workbook Views

- [x] Normal view (slice 23: view.mode normal/pageBreakPreview/pageLayout persisted, sidebar mode buttons, xlsx sheetView round-trip)
- [x] Page Break Preview (drag breaks, page numbers, print area shading) (slice 23: sheet.pageBreakPreview pages from print area/used range + manual breaks + page order, sidebar page list; grid drag/shading open)
- [x] Page Layout view (headers/footers editing in place, rulers) (slice 23: pageLayout mode + ruler toggle; header/footer model from slice 16, in-place grid editing open)
- [x] Custom Views (add/show/delete, print settings + hidden rows/cols/filters inclusion) (slice 23: add/show/delete with optional print-settings and hidden rows/cols + AutoFilter capture/restore)
- [x] Full Screen mode (slice 23: persisted toggle + browser fullscreen API from sidebar)
- [x] Focus Cell (highlight row/column of active cell, color choice) (slice 23: focusCell toggle + colour persisted; grid crosshair rendering open)
- [x] Sheet View (per-user sort/filter view, create/rename/exit/keep, temporary views in co-authoring) (slice 23: create/rename/apply/exit/keep/delete, temporary drops on exit, AutoFilter snapshot per view)

### Show

- [x] Ruler toggle (Page Layout) (slice 23: showRuler persisted + sidebar toggle)
- [x] Gridlines toggle (slice 23: synced into pageSetup.showGridLines, xlsx round-trip)
- [x] Formula Bar toggle (slice 23: showFormulaBar persisted + sidebar toggle)
- [x] Headings toggle (row/column headers) (slice 23: synced into pageSetup.showHeadings, xlsx round-trip)
- [x] Navigation pane / selection pane (slice 23: navigationPane sheets/tables/charts/defined names, sidebar list)

### Zoom

- [x] Zoom slider + percentage, zoom dialog (preset/custom/selection) (slice 23: per-sheet zoom 10–400, slider + presets 50/75/100/150/200 + custom percent, xlsx zoomScale)
- [x] 100% button, Zoom to Selection (slice 23: 100% button + zoomToSelection fits range px size into viewport)
- [x] Ctrl+mouse-wheel zoom (slice 23: Ctrl+wheel over grid, throttled, server setZoom)

### Window

- [x] New Window (same workbook second window) (slice 23: windows model, newWindow with own sheet/mode/zoom)
- [x] Arrange All (tiled, horizontal, vertical, cascade; active workbook windows only) (slice 23: arrangeWindows percent rects for visible windows)
- [x] Freeze Panes (freeze top row, first column, custom at selection) (slice 23: freezePanes topRow/firstColumn/custom, xlsx freeze round-trip)
- [x] Unfreeze panes (slice 23: freezePanes kind none)
- [x] Split window (horizontal/vertical/both, draggable splitters) (slice 23: per-sheet split panes model + sidebar; draggable grid splitters open)
- [x] Remove split (slice 23: removeSplit)
- [x] Hide/Unhide workbook window (slice 23: setWindowHidden, last visible window protected)
- [x] View Side by Side, synchronous scrolling, reset window position (slice 23: setSideBySide + synchronousScrolling + resetWindowPosition)
- [x] Switch Windows menu (slice 23: sidebar window list + switchWindow restores sheet/mode/zoom)
- [x] Save workspace concept (legacy) (slice 23: exportWorkspace/importWorkspace snapshot of view/custom/sheet views/windows)
- [ ] Macros view entry (see Automate)

### Sheet / Grid Display

- [ ] Row heights/column widths rendering, hidden row/col indicators
- [ ] Sheet tab bar (scroll, active tab, tab colors, add sheet button)
- [ ] Status bar: ready/edit mode, average/count/sum of selection, caps/num/scroll lock, macro recording, accessibility checker, sheet view, zoom controls, customize status bar menu
- [ ] Scroll bars, scroll lock behaviour, end mode
- [ ] Cell selection rendering (active cell, range, fill handle, copy marquee)
- [ ] Formula bar + Name Box rendering (see Home Editing)
- [ ] Ribbon: tabs, groups, dialog launchers, collapse/expand, auto-hide, customize ribbon, quick access toolbar customize
- [ ] Contextual tabs appear for tables/charts/pivots/shapes/etc.
- [ ] Backstage view (see File)
- [ ] Dark mode / office theme (colorful, dark gray, black, white) UI themes
- [ ] Touch mode spacing toggle
- [ ] High-contrast / forced-colors support (see Accessibility)
- [ ] Multiple monitor / window resize behaviour

## Automate / Macros / VBA

- [ ] Record Macro (name, shortcut key, store in workbook/personal/new, description)
- [ ] Stop recording, relative references toggle
- [ ] Run macro dialog (list, run, step into, edit, delete, options)
- [ ] Macro security settings (disable all, disable with notification, digitally signed only, enable all)
- [ ] Trusted locations / trusted documents for macros
- [ ] VBA editor equivalent: project explorer, code windows, properties, immediate window, locals/watch, breakpoints, step execution — status: explicitly decided (implemented, subset, or documented non-goal)
- [ ] VBA language support status: syntax, objects (Workbook/Worksheet/Range), events — explicitly decided
- [ ] Office Scripts (TypeScript) record/edit/run, script gallery
- [ ] Power Automate flows integration entry point
- [ ] Custom functions via add-ins / script functions status
- [ ] Add-ins: Excel add-ins dialog, COM add-ins, web add-ins (task pane/content), store
- [ ] Developer tab: Visual Basic, Macros, Record, Use Relative References, Add-ins, Controls (form controls, ActiveX), Source (XML maps), Document Panel
- [ ] Form controls: button, combo box, check box, spin button, list box, option button, group box, label, scroll bar (link cell, format control)
- [ ] ActiveX controls status (explicitly decided)
- [ ] Assign macro to shape/button/control
- [ ] Workbook/sheet events (open, activate, change, selection change) status
- [ ] UserForms status (explicitly decided)
- [ ] .xlsm macro preservation on round-trip even if not executed
- [ ] Macro virus / content blocked banner behaviour

## PivotTables & PivotCharts

- [ ] Insert PivotTable dialog (source table/range/external/data model, destination new/existing sheet)
- [ ] Recommended PivotTables
- [ ] PivotTable Fields pane (search, field list, drag to Filters/Columns/Rows/Values, defer layout update)
- [ ] Field settings: custom name, subtotals (auto/none/custom functions), layout (show in outline/compact/tabular, repeat item labels, blank line after item), filters, sort
- [ ] Value field settings: summarize by (sum, count, average, max, min, product, count numbers, stddev, var, etc.), number format
- [ ] Show values as (no calc, % of grand total/column/row/parent, difference from, % difference, running total, % running total, rank smallest/largest, index)
- [ ] Calculated fields (formula, insert/delete), calculated items
- [ ] Solve order, list formulas (calculated fields/items)
- [ ] Grouping: dates (seconds..years), numbers (start/end/by), manual selection grouping, ungroup
- [ ] Expand/collapse field items, expand/collapse entire field, drill down (double-click detail sheet)
- [ ] Sort pivot (A-Z, Z-A, more sort options, manual drag order, sort by value)
- [ ] Filter pivot: label filters, value filters, top 10, manual item checkboxes, search
- [ ] Report filter pages (show report filter pages)
- [ ] Grand totals on/off for rows/columns, subtotals position (top/bottom/do not show)
- [ ] Layout: compact/outline/tabular form, blank rows, repeat all item labels
- [ ] PivotTable Options dialog (layout & format, totals & filters, display, printing, data: save source data, refresh on open, number of items to retain)
- [ ] Refresh pivot, refresh all, change data source, clear all, select (entire table/labels/values)
- [ ] Move pivot table, clear pivot
- [ ] Pivot styles gallery + custom pivot styles, banded rows/columns, row/column headers toggles
- [ ] Conditional formatting on pivot values (scoped to cells/field)
- [ ] Slicers/timelines connected to pivot (see Insert)
- [ ] GETPIVOTDATA generation when referencing pivot cell (toggle)
- [ ] OLAP pivot: cube fields, MDX, member properties, named sets, KPI display
- [ ] Data Model pivot: relationships, measures (DAX), hierarchies, distinct count aggregation
- [ ] Implicit measures, explicit measures in field list
- [ ] PivotChart insertion (from pivot or data)
- [ ] PivotChart field buttons (show/hide, filter from chart), field list linkage
- [ ] PivotChart types/styles/layouts matching chart section
- [ ] Classic pivot layout / drag fields in grid option
- [ ] Show items with no data, show empty rows/columns handling, #DIV/0! etc. error display option, empty cell display text
- [ ] Preserve cell formatting on update toggle, autofit column widths on update toggle
- [ ] Pivot cache sharing, cache refresh semantics, source data saved in file
- [ ] Very large pivot performance (server-side aggregation)

## Conditional Formatting

- [x] Highlight Cells Rules: greater/less/between/equal, text contains, date occurring, duplicate/unique values (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] Top/Bottom Rules: top/bottom 10 items, top/bottom 10%, above/below average (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [ ] Data Bars (gradient/solid, min/max types: number/percent/formula/percentile/automatic, negative bar color/axis position, border)
- [ ] Color Scales (2-color, 3-color, min/mid/max types and values)
- [ ] Icon Sets (directional, shapes, indicators, ratings; icon thresholds value/percent/percentile/formula, reverse order, show icon only)
- [ ] Custom icon sets (per-threshold icon choice)
- [x] New Rule dialog: format all cells by value, only cells that contain, top/bottom ranked, above/below average, unique/duplicate, formula-based (slice 4: sidebar New Rule form)
- [x] Formula-based rules with relative/absolute references (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [ ] Rule formats: number format, font, border, fill
- [x] Manage Rules dialog (scope this worksheet/other sheets/table/pivot, edit/delete, priority order, stop if true) (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [ ] Clear rules (from selection, entire sheet, table, pivot) (slice 4: entire sheet done)
- [ ] Rules applied to tables/pivots with correct scoping
- [ ] Conditional format evaluation order and precedence vs manual formatting
- [ ] CF with text, dates, errors, blanks handling matching Excel
- [ ] CF survives sort/filter/insert/delete rows-columns with range adjustment
- [ ] CF in print/PDF output identical to screen

## Data Validation

- [x] Validation criteria: any value, whole number, decimal, list, date, time, text length, custom formula (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] Operators: between/not between, equal/not equal, greater/less (or equal) (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] List source: typed list, range, table column, named range; in-cell dropdown toggle (slice 4: typed/range/named via formula field)
- [x] Ignore blank option (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] Input message (title, message, show when cell selected) (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [x] Error alert styles: stop, warning, information (title, message, icons) (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [ ] Circle invalid data / clear validation circles (slice 4: server readout list; grid circles pending)
- [ ] Copy validation via paste special
- [x] Validation applied to ranges, whole rows/columns (slice 3: model + server evaluation + xlsx; panel UI slice 4)
- [ ] Dropdown search/autocomplete behaviour
- [ ] Validation with dynamic array spill list source
- [ ] Invalid existing data handling on rule change

## Protection

- [ ] Protect Sheet dialog: password, allow list (select locked/unlocked, format cells/columns/rows, insert/delete columns/rows/hyperlinks, sort, autofilter, pivot reports, objects, scenarios)
- [ ] Unprotect sheet (password prompt)
- [ ] Locked cell attribute, hidden formula attribute (Format Cells Protection tab)
- [ ] Allow Edit Ranges (ranges, passwords, permissions, title)
- [ ] Protect Workbook: structure (sheet add/delete/move/rename/hide), windows; password
- [ ] Encrypt with password (document open password), remove password
- [ ] Mark as Final
- [ ] Restrict access / IRM (read/change permissions, expiration)
- [ ] Digital signatures (add, view, remove; signature line)
- [ ] Protected View for untrusted files (banner, enable editing)
- [ ] Trusted documents / locations behaviour
- [ ] Password strength / hashing matching OOXML specs for round-trip
- [ ] Protection enforced server-side (client cannot bypass via API)

## Collaboration / Co-authoring / Comments

- [ ] Real-time co-authoring: multiple editors, live cell edits via websocket diffs
- [ ] Presence: avatars, colored selection carets per collaborator, name flags
- [ ] Follow collaborator view mode
- [ ] Conflict resolution when editing same cell (last writer wins + notice, no data loss)
- [ ] Threaded comments with @mentions, replies, resolve (see Review)
- [ ] Comments pane, comment notifications
- [ ] Share dialog: invite by email/link, view vs edit, expiration, password on link
- [ ] Version history: autosave versions, view/restore/compare versions, named versions
- [ ] Change tracking / show changes pane (who changed what cell, old/new value, filter by sheet/range/person/time)
- [ ] Sheet views per user (own sort/filter without affecting others)
- [ ] Co-authoring with tables, pivots, charts, conditional formatting, data validation, Power Query refresh conflicts handled
- [ ] Offline editing queue + sync on reconnect
- [ ] Guest/anonymous link editing rules
- [ ] Permission enforcement server-side (viewer cannot edit via API)
- [ ] Activity feed / file activity
- [ ] Real-time typing indicators in formula bar / cell being edited lock soft-warning

## Accessibility

- [ ] Full keyboard operability of grid, ribbon (Alt keytips), dialogs, panes
- [ ] Screen reader support: cell address/value/formula announcement, sheet tabs, selection changes, table headers, chart descriptions
- [ ] Accessibility Checker rules (alt text, table header, merged cells, sheet name, contrast, etc.)
- [ ] Alt text on images, charts, shapes, tables, pivots, sparklines
- [ ] Reading order for objects
- [ ] Color contrast meeting WCAG for UI and default content; not color-only meaning warnings
- [ ] High contrast / forced colors mode support
- [ ] Zoom to 400% without loss, text scaling
- [ ] Focus visible indicators everywhere
- [ ] Reduced motion respect
- [ ] Voice control / dictation entry into cells
- [ ] Accessible PDF export (tags, reading order, alt text)
- [ ] Keyboard shortcut discoverability (tooltips show shortcuts)

## Printing / Page Setup

- [ ] Print preview (accurate pagination, zoom, page navigation)
- [ ] Printer selection, copies, collation
- [ ] Print what: active sheets, entire workbook, selection, selected chart/table
- [ ] Page range (all, custom from-to)
- [ ] Single/double-sided, stapling/finishing options passthrough where available
- [ ] Orientation, paper size, margins (see Page Layout) reflected in preview
- [ ] Scaling fit-to-page / % in print settings
- [ ] Headers/footers printed, different first/odd/even pages
- [ ] Print titles repeat rows/columns on each page
- [ ] Gridlines/headings printing options
- [ ] Comments/notes printing (end of sheet / as displayed)
- [ ] Cell errors printing options (displayed, blank, --, #N/A)
- [ ] Black & white, draft quality printing
- [ ] Page breaks manual/automatic, break preview adjustment
- [ ] Print area multiple ranges (each on separate page)
- [ ] Chart sheet / embedded chart printing
- [ ] PDF export identical pagination to print preview
- [ ] Server-side print rendering (client receives rendered pages/PDF)

## Keyboard Shortcuts

- [ ] Navigation: arrows, Ctrl+arrows, Home, Ctrl+Home/End, PageUp/Down, Alt+PageUp/Down, Ctrl+PageUp/Down sheet switch
- [ ] Selection: Shift+arrows, Ctrl+Shift+arrows, Ctrl+A, Ctrl+Space, Shift+Space, F8 extend, Shift+F8 add selection
- [ ] Editing: F2, Enter, Tab, Esc, Backspace/Delete, Ctrl+Enter, Alt+Enter, Ctrl+; / Ctrl+Shift+;
- [ ] Clipboard: Ctrl+X/C/V, Ctrl+Alt+V paste special
- [ ] Formatting: Ctrl+1 format cells, Ctrl+B/I/U, Ctrl+5 strikethrough, Ctrl+Shift+~ / $ / % / ^ / # / @ / ! number formats
- [ ] Fill: Ctrl+D, Ctrl+R, Ctrl+E flash fill
- [ ] Find/Replace/Go To: Ctrl+F, Ctrl+H, Ctrl+G, F5
- [ ] Insert/delete: Ctrl+Shift++ insert, Ctrl+- delete, Ctrl+9 hide rows, Ctrl+0 hide columns, Ctrl+Shift+9/0 unhide
- [ ] Outline: Alt+Shift+Right/Left group/ungroup, Alt+Shift+= autosum
- [ ] Formulas: F4 reference cycle/repeat, F9 calculate, Shift+F9 sheet calc, Ctrl+` show formulas, Ctrl+Shift+Enter array formula (legacy CSE), Alt+= autosum, Shift+F3 insert function, Ctrl+A/Ctrl+Shift+A function arguments in edit
- [ ] Workbook: Ctrl+N/O/S/W, Ctrl+P print, F12 save as, Ctrl+Z/Y undo/redo, F7 spelling, Alt+F8 macros, Alt+F11 VBA (if supported)
- [ ] Ribbon keytips: Alt + letter sequences for every ribbon command
- [ ] Quick Access Toolbar Alt+1..9
- [ ] Table/filter: Ctrl+T table, Ctrl+Shift+L filter, Alt+Down filter dropdown / pick list
- [ ] Chart: F11 chart sheet, Alt+F1 embedded chart
- [ ] Comments: Shift+F2 new note, Ctrl+Shift+F2 threaded comment (as Excel)
- [ ] Hyperlink Ctrl+K
- [ ] Name Manager Ctrl+F3, Define Name Ctrl+Shift+F3, Create names from selection
- [ ] Window: Ctrl+F6 switch workbook, Ctrl+F9 minimize, Ctrl+F10 maximize/restore
- [ ] Zoom/mouse: Ctrl+wheel zoom, Ctrl+click multi-select
- [ ] Data: Ctrl+Alt+F5 refresh all, Alt+A.. data keytips
- [ ] Function keys F1 help, F6 pane cycling, F10 keytips, F11 chart, F12 save as
- [ ] Customizable shortcuts status (explicitly decided)
- [ ] Shortcut help / cheat sheet surface

## File Formats & Round-Trip Fidelity

- [ ] .xlsx read: values, formulas, styles, dimensions, merged cells, freeze panes, filters, sorts
- [ ] .xlsx write lossless round-trip of all features in this checklist
- [ ] .xlsm read/write incl. macro (vbaProject) preservation
- [ ] .xlsb binary read/write
- [ ] .xls (BIFF8) read, write with compatibility warnings
- [ ] .xltx/.xltm templates, .xlam add-ins
- [ ] .csv read (delimiter detection, encoding UTF-8/BOM, quoted fields, type inference options)
- [ ] .csv write (active sheet, encoding options, delimiter options)
- [ ] .tsv/.txt fixed-width and delimited import/export
- [ ] .ods read/write (values, formulas translated, styles)
- [ ] .pdf export (see Printing)
- [ ] HTML export/import of sheets/ranges
- [ ] XML spreadsheet 2003 import/export, XML maps (see Data)
- [ ] Charts round-trip: type, series, axes, formatting, data labels, trendlines preserved xlsx↔xlsx and degraded gracefully to ods/xls
- [ ] PivotTables round-trip: cache, layout, fields, calculated fields, styles, slicers/timelines
- [ ] Conditional formatting round-trip: all rule types incl. data bars/color scales/icon sets/formula rules
- [ ] Data validation round-trip: lists (incl. external/named), custom formulas, messages/alerts
- [ ] Defined names round-trip: workbook/sheet scope, hidden, built-in names
- [ ] External links round-trip: cached values, link targets, update settings, broken link handling
- [ ] Tables (ListObjects) round-trip: style, structured refs, total row, calculated columns
- [ ] Images/shapes/SmartArt/drawings round-trip with anchoring
- [ ] Comments/notes/threaded comments round-trip (incl. authors, resolved state)
- [ ] Hyperlinks round-trip (internal, external, email)
- [ ] Protection round-trip: sheet/workbook passwords hashes, edit ranges
- [ ] Print settings/page setup/header-footer round-trip
- [ ] Themes/styles round-trip: theme colors/fonts/effects, cell/table/pivot/slicer styles
- [ ] Custom number formats round-trip verbatim
- [ ] Data model / Power Pivot + DAX measures round-trip
- [ ] Power Query queries (M code, connections, load destinations) round-trip
- [ ] Dynamic array formulas + spill metadata round-trip, _xlfn prefix handling for newer functions
- [ ] LAMBDA/LET and helper functions round-trip
- [ ] Rich data types (stocks/geography/images/checkbox) round-trip
- [ ] Workbook metadata/core properties round-trip, custom properties
- [ ] Very hidden sheets, sheet tab colors, active sheet/cell, selections, zoom, views round-trip
- [ ] Error values and cached formula results stored so viewers without calc show correct values
- [ ] Corrupt/partial file recovery, repair prompt behaviour
- [ ] Large file streaming parse/export server-side without loading all in client

## Performance & Limits

- [ ] Grid limits: 1,048,576 rows × 16,384 columns (XFD) addressable
- [ ] Cell character limit 32,767; formula length 8,192; arguments 255; nested function levels 64
- [ ] Function argument / array size limits matching Excel
- [ ] Column width max 255, row height max 409 pt, zoom 10%–400%
- [ ] Sheet name 31 chars, workbook sheet count memory-bound
- [ ] Hyperlinks per sheet, conditional format rules, data validation scale tested
- [ ] Virtualized rendering: smooth scroll over 1M rows, viewport-windowed server fetch
- [ ] Fast open of large workbooks (100MB+ xlsx) server-side parse, progressive sheet load
- [ ] Recalculation of 100k+ formula cells within acceptable latency, incremental dirty-only recalc
- [ ] Sort/filter of 1M rows server-side
- [ ] Pivot aggregation over 1M+ rows server-side
- [ ] Power Query refresh over large sources server-side
- [ ] Copy/paste of 100k+ cells, fill of large ranges
- [ ] Undo history depth at least 100 actions
- [ ] Memory limits / graceful degradation errors matching Excel messages where feasible
- [ ] Concurrent editors scale (10+ simultaneous) without diff storms
- [ ] Bandwidth: diff-based updates, no full-sheet resend on edit

## Error Values & Diagnostics

- [ ] #DIV/0! division by zero/empty
- [ ] #N/A not available (NA(), lookup miss)
- [ ] #NAME? unknown name/function
- [ ] #NULL! invalid intersection
- [ ] #NUM! invalid numeric (overflow, invalid argument)
- [ ] #REF! invalid reference
- [ ] #VALUE! wrong type
- [ ] #GETTING_DATA external data pending
- [ ] #SPILL! spill range blocked / too large / unknown
- [ ] #CALC! calculation error (empty array, LAMBDA errors)
- [ ] #FIELD! rich data field error
- [ ] #CONNECT! data type connection error
- [ ] #BLOCKED! blocked external content / linked data
- [ ] #UNKNOWN! unrecognized rich data
- [ ] #BUSY! async function pending (where applicable)
- [ ] ##### column too narrow / negative date-time display
- [ ] Circular reference warning + 0 display behaviour
- [ ] Error propagation through dependents matching Excel
- [ ] IFERROR/IFNA/ISERROR/ERROR.TYPE semantics per error type
- [ ] Error indicator smart tags with explanations and fixes

## Custom Number Formats

- [ ] Format code sections: positive;negative;zero;text
- [ ] Placeholders 0, #, ? digit behaviour
- [ ] Decimal point, thousands separator, scaling commas (thousands/millions display)
- [ ] Percent %, scientific E+/E-, fractions ?/? and ?/?? etc.
- [ ] Date codes d/dd/ddd/dddd, m/mm/mmm/mmmm/mmmmm, yy/yyyy, era/locale codes
- [ ] Time codes h/hh, m/mm minutes, s/ss, fractional seconds .0, AM/PM, A/P, elapsed [h]/[m]/[s]
- [ ] Color codes [Red], [Blue], [Color n] etc.
- [ ] Condition codes [>100], [<=...] with sections
- [ ] Currency/locale codes [$€-x-euro], [$$-409], locale IDs in formats
- [ ] Text section @ placeholder, quoted literals, escaped chars, _ (space width), * (repeat fill)
- [ ] Accounting alignment formats _($* #,##0.00_)
- [ ] Custom format manager: create/edit/delete, type list, sample preview
- [ ] Built-in formats cannot be deleted, custom stored in workbook
- [ ] Format code validation/error handling
- [ ] TEXT() function using format codes identically to cell formatting

## Themes & Styles (system)

- [ ] Theme color palette: 12 theme colors (lt1/dk1/lt2/dk2/accent1-6/hlink/folHlink) with tint/shade steps
- [ ] Theme fonts major/minor (headings/body) propagation
- [ ] Theme effects (lines/fills) for shapes/charts/SmartArt
- [ ] Cell styles tied to theme update on theme change
- [ ] Table/pivot/slicer/timeline/chart styles tied to theme accents
- [ ] Custom theme save/load (.thmx) and share
- [ ] Style gallery live preview on hover
- [ ] Default workbook template (Book.xltx) / sheet template (Sheet.xltx) concept
- [ ] Normal style modification propagates workbook-wide
- [ ] Style name conflicts on copy between workbooks resolved like Excel

## Grid & Cell Fundamentals

- [ ] Cell selection, active cell, range selection visuals
- [ ] Row/column headers, select all corner, header highlighting of selection
- [ ] Gridlines rendering, cell borders rendering at all zooms
- [ ] Text overflow into adjacent empty cells, truncation by occupied neighbour
- [ ] Wrapped text row auto-height, merged cell text layout
- [ ] Number/date/time/bool/error alignment defaults (numbers right, text left, bool/error center)
- [ ] Scientific display for very large/small numbers in General format
- [ ] Date/time entry parsing by locale, two-digit year pivot rule
- [ ] Fraction entry (0 1/2), percent entry, currency entry parsing
- [ ] Boolean TRUE/FALSE entry and display by locale
- [ ] Leading apostrophe forces text, quote prefix preservation in file
- [ ] Equals sign starts formula; +/− formula entry compatibility
- [ ] Sheet name quoting in references ('My Sheet'!A1)
- [ ] Column letters A..XFD, row numbers, R1C1 headers toggle
- [ ] Frozen pane rendering + split rendering
- [ ] Filter dropdown buttons, table header buttons, pivot field buttons rendering
- [ ] Comment/note indicators, error indicators, data validation dropdown arrow rendering
- [ ] In-cell checkbox rendering and toggling
- [ ] Image in cell rendering/scaling
- [ ] Rich text runs rendering in cell and formula bar
- [ ] Hyperlink styling/visited state
- [ ] Scroll behaviour: wheel, trackpad, keyboard, scrollbar drag with tooltip, touch pan/pinch zoom
- [ ] Selection statistics in status bar live update
