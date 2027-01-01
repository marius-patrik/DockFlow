# Sheet — Excel Parity Checklist <!-- req:sheet-0001 -->

## Implemented requirements <!-- req:sheet-0002 -->

## Sheet <!-- req:sheet-0003 -->

Status: partial (PRD §5.12). The Univer grid with a server formula <!-- req:sheet-0004 -->
engine is live; counted boxes at the last contract extraction:
 in the checklist below, which is the
parity record, and parity work resumes after the freeze
(PRD §10). Checklist annotations record slices through 23,
beyond the master plan's slice-15 status. The exact architecture,
calculation and xlsx contract from the master plan is in the
Contract section below, merged with the module contracts that
carry the per-module detail; future remainder, open decisions
and honest partials are not in this header and live in the open
checklist boxes.

### Purpose <!-- req:sheet-0005 -->

The `sheet` panel edits workbooks — cells, formulas, formatting, <!-- req:sheet-0006 -->
tables, charts, data tools — with all calculation and file conversion
on the server, so results are identical for the UI, agents, and
exports.

### Behaviour and interfaces <!-- req:sheet-0007 -->

- Univer renders the grid; tools register through the global toolbar, <!-- req:sheet-0008 -->
  omnibar, context menus, and keybindings, with a workbook list
  sidebar consistent with the main sidebar. EN/CS/SK throughout.
- Server formula engine: arithmetic/comparison/concatenation/percent, <!-- req:sheet-0009 -->
  cell and range refs including cross-sheet, dependency recursion with
  cycle detection, and core plus criteria/lookup/text/date/statistical
  functions, with Excel error codes per cell.
- Defined names (workbook/sheet-scoped), conditional formatting and <!-- req:sheet-0010 -->
  data validation with Name Manager and rules editors, an Insert
  Function catalogue, workbook properties and inspection, find/replace
  and Go To, sort/filter and data tools, clipboard and fill
  operations, structural cell operations with reference rewriting,
  Home formatting and styles, bound tables with structured references,
  outline groups and subtotals, hyperlinks and symbols, templates.

### API, data and persistence <!-- req:sheet-0011 -->

- Model `plugins/sheet/functions/sheet-model.ts`: the Univer snapshot subset Dockflow <!-- req:sheet-0012 -->
  persists (sheets, cellData with value/formula/style, merges,
  row/column dimensions, freeze panes), zod-validated at every
  boundary.
- tRPC `sheet.*`: list/get/create/update/delete, calculate, <!-- req:sheet-0013 -->
  `evaluateRules`, importXlsx/exportXlsx, and host-gated
  openFile/saveFile for workspace `.xlsx`. Every procedure is an MCP
  tool automatically (`dockflow_sheet_*`, ADR-0028).
- Workbooks persist in Postgres `sheet_workbooks` (per account, jsonb <!-- req:sheet-0014 -->
  snapshot) with a localStorage mirror. xlsx/CSV/TSV round-trip
  covers values, formulas with server-computed cached results, merges,
  dimensions, hidden rows/columns/sheets, freeze panes, and basic
  styles; calculation (`packages/server/src/sheet-calc.ts`) and xlsx handling
  (`packages/server/src/sheet-xlsx.ts`, ExcelJS) run on the server.

### Configuration <!-- req:sheet-0015 -->

Workbook-level configuration (defined names, rules, styles, themes, <!-- req:sheet-0016 -->
page setup, view state) lives in the workbook model and round-trips
through xlsx where the format carries it; panel behaviour follows the
shell settings, theme registry, and profile layers. There is no
dedicated `sheet` namespace in `settings.yaml` today; adding one
follows the schema-driven settings contract when panel-level
preferences land.

### Invariants and security <!-- req:sheet-0017 -->

- Calculation is server-authoritative (ADR-0017): the client sends <!-- req:sheet-0018 -->
  edits and renders returned values, and exports write the same
  server-computed cached results beside formulas.
- Every procedure requires a session and is scoped to the owning <!-- req:sheet-0019 -->
  account; workspace file open/save is host-access gated and passes
  the workspace-path guard.
- Formula evaluation is bounded and cycle-safe; invalid input yields <!-- req:sheet-0020 -->
  Excel error codes in cells, never a crashed workbook.

### Verification <!-- req:sheet-0021 -->

`.dev/scripts/sheet-smoke.ts` exercises calculation, rules evaluation, and <!-- req:sheet-0022 -->
xlsx round-trip; `bun run verify` gates unit tests, format, and UI
screenshots. Parity boxes flip only on end-to-end verification
(ADR-0022).

### Contract — architecture, calculation and xlsx <!-- req:sheet-0959 -->

- Client: Univer (`@univerjs/presets` + <!-- req:sheet-0960 -->
  `@univerjs/preset-sheets-core`, maintainer-approved stack)
  renders the grid in the `sheet` panel; tools register through
  the global toolbar, omnibar, context menus and keybindings,
  with a workbook list sidebar and a localStorage mirror. EN/CS/SK
  throughout.
- Server: all processing. Formula calculation <!-- req:sheet-0961 -->
  (`packages/server/src/sheet-calc.ts` plus the function-library
  modules), `.xlsx` parsing/export via ExcelJS
  (`packages/server/src/sheet-xlsx.ts`), persistence in Postgres
  `sheet_workbooks` (per account, jsonb snapshot). The model is
  `plugins/sheet/functions/sheet-model.ts`, the Univer snapshot
  subset Dockflow persists (sheets, cellData with
  value/formula/style, merges, row/column dimensions, freeze
  panes), zod-validated at every boundary.
- API: `sheet.*` tRPC (list/get/create/update/delete, calculate, <!-- req:sheet-0962 -->
  `evaluateRules`, importXlsx/exportXlsx, host-gated
  openFile/saveFile for workspace `.xlsx`, and the per-module
  catalogue/operation procedures). Every procedure is an MCP tool
  automatically (`dockflow_sheet_*`, ADR-0028), session-gated and
  scoped to the owning account; workspace file open/save is
  host-access gated and passes the workspace-path guard.
- Calculation is server-authoritative: arithmetic, comparison, <!-- req:sheet-0963 -->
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
- xlsx round-trip covers values (number/string/boolean/date), <!-- req:sheet-0964 -->
  formulas with cached results, merges, column widths, row
  heights, hidden rows/columns/sheets, freeze panes and basic
  font/fill/alignment/number-format styles; CSV/TSV, templates,
  duplicate and statistics ride the same server pipeline. The
  module contracts (`sheet-*.md` in this directory, indexed in
  [README.md](README.md)) carry the exact per-module detail:
  calculation, functions, workbook file, cell styles, charts,
  tables, sort/filter, structure, view, what-if, audit and the
  rest.
- Workbook-level configuration (defined names, rules, styles, <!-- req:sheet-0965 -->
  themes, page setup, view state) lives in the workbook model and
  round-trips through xlsx where the format carries it; panel
  behaviour follows the shell settings, theme registry and
  profile layers. There is no dedicated `sheet` namespace in
  `settings.yaml`.
- Verification: `.dev/scripts/sheet-smoke.ts` exercises <!-- req:sheet-0966 -->
  calculation, rules evaluation and xlsx round-trip; unit tests
  cover the pure engines. A parity box flips only in the change
  that lands and verifies it, with the verification named inline
  (ADR-0022).

### Links <!-- req:sheet-0023 -->

- Product: [PRD §5.12](../PRD.md); requirements: <!-- req:sheet-0024 -->
  [sheet.md](sheet.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md), <!-- req:sheet-0025 -->
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Contract: [sheet-app](sheet-app.md) (future remainder and <!-- req:sheet-0026 -->
  sequencing; the implemented contract is the Contract section
  above plus the module contracts)
- Module requirements: the `sheet-*.md` contracts in this <!-- req:sheet-0027 -->
  directory (calculation, functions, workbook file, cell styles,
  charts, tables, sort/filter, structure, view, what-if, audit,
  and the rest), indexed in [README.md](README.md)
- Sibling contracts: [shell.md](shell.md), [slide.md](slide.md), <!-- req:sheet-0028 -->
  [document.md](document.md)

## Parity checklist <!-- req:sheet-0029 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:sheet-0030 -->

> **Parity = every box checked + verified.** A box is checked only when the <!-- req:sheet-0031 -->
> feature works end-to-end and has been verified against Excel behaviour
> (including file round-trip where applicable), not merely when UI exists.
> Implementation works through this list **top-down**; update boxes as each
> item lands. Do not skip ahead to lower sections while earlier items are
> unchecked without noting why.

## Architecture (maintainer rule) <!-- req:sheet-0032 -->

- **All processing is server-side; the client is frontend only.** <!-- req:sheet-0033 -->
- Sheet formula engine / calculation runs on the server. <!-- req:sheet-0034 -->
- `.xlsx` (and other format) parsing and export run on the server. <!-- req:sheet-0035 -->
- The client renders the grid, captures edits/commands, sends them to the <!-- req:sheet-0036 -->
  server, and receives computed values / cell diffs back.
- No formula evaluation, file parsing, pivot calculation, Power Query <!-- req:sheet-0037 -->
  transform, chart data computation, or print rendering logic in the client
  beyond display formatting of server-supplied values.
- Latency strategy: <!-- req:sheet-0038 -->
  - Optimistic local echo of typed values/formatting so typing never waits <!-- req:sheet-0039 -->
    on the network; server result reconciles/overwrites on arrival.
  - Debounced/batched sync of edits (coalesce rapid keystrokes, range edits, <!-- req:sheet-0040 -->
    drag-fills into single server operations).
  - WebSocket push of computed diffs (changed cells, spill ranges, chart / <!-- req:sheet-0041 -->
    pivot / conditional-format updates, collaborator edits and presence).
  - Viewport-windowed data transfer: server sends only visible rows/columns <!-- req:sheet-0042 -->
    plus overscan; scrolling fetches further windows.
  - Server-side undo/redo stack per user/session so history survives reload. <!-- req:sheet-0043 -->
  - Offline/queued edits replay in order on reconnect; conflicts resolved <!-- req:sheet-0044 -->
    server-side with last-writer / OT-style rules surfaced to the user.

<!-- req:sheet-0045 -->

---

## File / Backstage <!-- req:sheet-0046 -->

- [x] New blank workbook <!-- req:sheet-0047 -->
- [x] New workbook from built-in templates (budget, calendar, invoice, etc.) <!-- req:sheet-0048 -->
- [ ] New workbook from custom / user templates (.xltx/.xltm) <!-- req:sheet-0049 -->
- [ ] Open .xlsx/.xlsm/.xlsb/.xls/.csv/.tsv/.txt/.ods/.xml/.html files (.xlsx open/import verified by smoke) <!-- req:sheet-0050 -->
- [ ] Open from recent files list (with pin/unpin, remove) <!-- req:sheet-0051 -->
- [ ] Open from cloud storage / shared locations <!-- req:sheet-0052 -->
- [x] Save (in place, preserving format) <!-- req:sheet-0053 -->
- [x] Save As (new name/location/format) (sheet.saveAs new saved workbook under new name, original untouched; format via exportXlsx/exportDelimited) <!-- req:sheet-0054 -->
- [x] Save a Copy <!-- req:sheet-0055 -->
- [ ] AutoSave toggle (cloud-backed workbooks) <!-- req:sheet-0056 -->
- [ ] AutoRecover: periodic recovery snapshot + recover unsaved workbooks <!-- req:sheet-0057 -->
- [ ] Recover previous versions / version history browse + restore <!-- req:sheet-0058 -->
- [ ] Rename workbook in title bar <!-- req:sheet-0059 -->
- [x] Workbook properties: title, author, tags, category, comments, status (model + sidebar editor + xlsx core/app properties round-trip) <!-- req:sheet-0060 -->
- [x] Custom document properties (text/number/date/yes-no) (model + editor + server validation; kept in Dockflow, xlsx export does not write them — ExcelJS has no custom-properties writer) <!-- req:sheet-0061 -->
- [x] Document statistics (sheets, cells used, etc.) <!-- req:sheet-0062 -->
- [ ] Protect Workbook entry point (structure/windows, password) <!-- req:sheet-0063 -->
- [ ] Encrypt with password (open password) <!-- req:sheet-0064 -->
- [x] Mark as Final (read-only final status) (final flag, server rejects updates until cleared via sheet.setFinal) <!-- req:sheet-0065 -->
- [ ] Restrict access / information rights management hooks <!-- req:sheet-0066 -->
- [ ] Add digital signature; view signatures <!-- req:sheet-0067 -->
- [x] Inspect Document: remove personal info, hidden rows/cols/sheets, comments, metadata (sheet.inspect report + removePersonalInfo transform) <!-- req:sheet-0068 -->
- [x] Check Accessibility entry point (sheet.accessibility — default sheet names, merged ranges, blank sheets, small text) <!-- req:sheet-0069 -->
- [x] Check Compatibility (features unsupported in older Excel versions) (sheet.compatibility — post-2007 functions, .xls row/column limits, sheet-name length) <!-- req:sheet-0070 -->
- [ ] Share: invite people, copy link, permission levels (view/edit) <!-- req:sheet-0071 -->
- [ ] Export to PDF <!-- req:sheet-0072 -->
- [ ] Export to XPS / other fixed formats <!-- req:sheet-0073 -->
- [ ] Export sheet/range as PDF with print settings <!-- req:sheet-0074 -->
- [ ] Change file type on export (xlsx/xlsb/xls/ods/csv/pdf) <!-- req:sheet-0075 -->
- [ ] Print backstage (preview, printer, copies, settings) <!-- req:sheet-0076 -->
- [ ] Account / signed-in user display <!-- req:sheet-0077 -->
- [ ] Options dialog (general, formulas, proofing, save, language, advanced, customize ribbon, quick access toolbar, add-ins, trust center) <!-- req:sheet-0078 -->
- [ ] Trust Center: trusted locations/documents, macro settings, external content, privacy <!-- req:sheet-0079 -->
- [ ] Close workbook (unsaved-changes prompt: save/don't save/cancel) <!-- req:sheet-0080 -->
- [ ] Multiple workbooks open simultaneously, switch between them <!-- req:sheet-0081 -->
- [ ] Workbook window management (arrange, split across monitors conceptually) <!-- req:sheet-0082 -->
- [ ] Startup screen with recent/pinned/templates <!-- req:sheet-0083 -->
- [ ] File associations / deep-link open by URL <!-- req:sheet-0084 -->

## Home <!-- req:sheet-0085 -->

### Clipboard <!-- req:sheet-0086 -->

- [x] Cut (Ctrl+X) cells/ranges/objects (sheet.cut moves range, overlap-safe) <!-- req:sheet-0087 -->
- [ ] Cut (Ctrl+X) cells/ranges/objects (sheet.cut moves range, overlap-safe; objects open): remaining part — Remaining: objects open <!-- req:sheet-0967 -->
- [x] Copy (Ctrl+C) cells/ranges/objects (sheet.copy payload) <!-- req:sheet-0088 -->
- [ ] Copy (Ctrl+C) cells/ranges/objects (sheet.copy payload; objects open): remaining part — Remaining: objects open <!-- req:sheet-0968 -->
- [x] Paste (Ctrl+V) (sheet.paste, relative references shift) <!-- req:sheet-0089 -->
- [x] Paste Special dialog (all, formulas, values, formats, comments, validation, all using source theme, all except borders, column widths, formulas+number formats, values+number formats) (all/formulas/values/formats/all-except-borders/formulas+number-formats/values+number-formats) <!-- req:sheet-0090 -->
- [ ] Paste Special dialog (all, formulas, values, formats, comments, validation, all using source theme, all except borders, column widths, formulas+number formats, values+number formats) (all/formulas/values/formats/all-except-borders/formulas+number-formats/values+number-formats; comments/validation/theme/column-widths open): remaining part — Remaining: comments/validation/theme/column-widths open <!-- req:sheet-0969 -->
- [x] Paste Special operations (add, subtract, multiply, divide) <!-- req:sheet-0091 -->
- [x] Paste Special: skip blanks, transpose <!-- req:sheet-0092 -->
- [ ] Paste options floating toolbar after paste (keep source formatting, match destination, values only, etc.) <!-- req:sheet-0093 -->
- [ ] Paste as picture / linked picture <!-- req:sheet-0094 -->
- [x] Paste link (formula link to source cells) (absolute =Sheet!$A$1) <!-- req:sheet-0095 -->
- [x] Format Painter (single use) (style-only paste from Clipboard & fill) <!-- req:sheet-0096 -->
- [ ] Format Painter (double-click lock for repeated use) <!-- req:sheet-0097 -->
- [ ] Clipboard history pane (multiple copied items, paste any, clear all) <!-- req:sheet-0098 -->
- [ ] Marching-ants copy marquee, Esc cancels <!-- req:sheet-0099 -->
- [ ] Copy/paste across workbooks and to/from external apps (HTML/RTF/plain text/image) <!-- req:sheet-0100 -->
- [ ] Cut/copy whole rows/columns; insert cut cells shifting destination <!-- req:sheet-0101 -->

### Font <!-- req:sheet-0102 -->

- [x] Font family picker (with recent fonts, theme fonts) (catalogue picker in Format section) <!-- req:sheet-0103 -->
- [ ] Font family picker (with recent fonts, theme fonts) (catalogue picker in Format section; recent/theme fonts open): remaining part — Remaining: recent/theme fonts open <!-- req:sheet-0970 -->
- [x] Font size picker + custom size <!-- req:sheet-0104 -->
- [x] Increase/decrease font size buttons (fontSizeDelta) <!-- req:sheet-0105 -->
- [x] Bold (Ctrl+B), Italic (Ctrl+I), Underline (Ctrl+U) (Format section toggles) <!-- req:sheet-0106 -->
- [ ] Bold (Ctrl+B), Italic (Ctrl+I), Underline (Ctrl+U) (Format section toggles; grid keybindings open): remaining part — Remaining: grid keybindings open <!-- req:sheet-0971 -->
- [x] Double underline, accounting underline variants (single/double/single+double accounting) <!-- req:sheet-0107 -->
- [x] Strikethrough <!-- req:sheet-0108 -->
- [x] Superscript / subscript (baseline) <!-- req:sheet-0109 -->
- [x] Font color picker (theme colors, standard colors, custom color, recent colors) (hex colour) <!-- req:sheet-0110 -->
- [ ] Font color picker (theme colors, standard colors, custom color, recent colors) (hex colour; theme/standard/recent galleries open): remaining part — Remaining: theme/standard/recent galleries open <!-- req:sheet-0972 -->
- [x] Fill (background) color picker (theme/standard/custom/recent, no fill) (hex + no fill) <!-- req:sheet-0111 -->
- [ ] Fill (background) color picker (theme/standard/custom/recent, no fill) (hex + no fill; galleries open): remaining part — Remaining: galleries open <!-- req:sheet-0973 -->
- [x] Borders menu: bottom/top/left/right, all, outside, thick box, double bottom, etc. (presets incl. inside H/V) <!-- req:sheet-0112 -->
- [x] Border line style and border color (13 styles + colour) <!-- req:sheet-0113 -->
- [ ] Draw borders / draw border grid / erase border modes <!-- req:sheet-0114 -->
- [x] More borders dialog (per-edge style/color, diagonal borders) (per-edge + diagonal data path) <!-- req:sheet-0115 -->
- [ ] More borders dialog (per-edge style/color, diagonal borders) (per-edge + diagonal data path; dialog surface open): remaining part — Remaining: dialog surface open <!-- req:sheet-0974 -->
- [ ] Format Cells dialog: Font tab (all effects, preview) <!-- req:sheet-0116 -->
- [ ] Mixed formatting within a cell (rich text runs: per-character font/size/color/bold/italic) <!-- req:sheet-0117 -->
- [x] Clear formats (keeps content) <!-- req:sheet-0118 -->
- [ ] Theme-aware font/color resolution when theme changes <!-- req:sheet-0119 -->

### Alignment <!-- req:sheet-0120 -->

- [x] Horizontal align: left, center, right <!-- req:sheet-0121 -->
- [x] Justify, distributed, fill, center across selection (fill/centerContinuous stored + xlsx) <!-- req:sheet-0122 -->
- [ ] Justify, distributed, fill, center across selection (fill/centerContinuous stored + xlsx; Univer render of those two open): remaining part — Remaining: Univer render of those two open <!-- req:sheet-0975 -->
- [x] Vertical align: top, middle, bottom <!-- req:sheet-0123 -->
- [x] Justify/distributed vertical (stored + xlsx) <!-- req:sheet-0124 -->
- [ ] Justify/distributed vertical (stored + xlsx; Univer render open): remaining part — Remaining: Univer render open <!-- req:sheet-0976 -->
- [x] Wrap text toggle <!-- req:sheet-0125 -->
- [x] Shrink to fit <!-- req:sheet-0126 -->
- [x] Merge & Center <!-- req:sheet-0127 -->
- [x] Merge Across, Merge Cells, Unmerge Cells <!-- req:sheet-0128 -->
- [x] Increase/decrease indent <!-- req:sheet-0129 -->
- [x] Orientation: angle up/down, vertical text, rotate 90° up/down, custom angle (-90..90) <!-- req:sheet-0130 -->
- [x] Text direction (left-to-right / right-to-left) <!-- req:sheet-0131 -->
- [ ] Format Cells dialog: Alignment tab (all options) <!-- req:sheet-0132 -->
- [x] Alignment applied to multi-cell selections and whole rows/columns (ranges + whole row/column clamp to used extent) <!-- req:sheet-0133 -->

### Number <!-- req:sheet-0134 -->

- [x] Number format dropdown (General, Number, Currency, Accounting, Short/Long Date, Time, Percentage, Fraction, Scientific, Text, More) (preset catalogue + custom pattern) <!-- req:sheet-0135 -->
- [x] Accounting format with currency symbol picker (USD/EUR accounting presets) <!-- req:sheet-0136 -->
- [ ] Accounting format with currency symbol picker (USD/EUR accounting presets; full symbol picker open): remaining part — Remaining: full symbol picker open <!-- req:sheet-0977 -->
- [x] Percent style button (Ctrl+Shift+%) (Percent button) <!-- req:sheet-0137 -->
- [ ] Percent style button (Ctrl+Shift+%) (Percent button; keybinding open): remaining part — Remaining: keybinding open <!-- req:sheet-0978 -->
- [x] Comma style (thousands separator, 2 decimals) <!-- req:sheet-0138 -->
- [x] Increase/decrease decimal places (decimalsDelta) <!-- req:sheet-0139 -->
- [x] Currency formats for all locales/currencies (USD/EUR presets + custom pattern for any symbol) <!-- req:sheet-0140 -->
- [ ] Currency formats for all locales/currencies (USD/EUR presets + custom pattern for any symbol; locale catalogue open): remaining part — Remaining: locale catalogue open <!-- req:sheet-0979 -->
- [x] Date formats (short, long, custom orderings, locale variants) (short/long + custom pattern) <!-- req:sheet-0141 -->
- [ ] Date formats (short, long, custom orderings, locale variants) (short/long + custom pattern; locale variants open): remaining part — Remaining: locale variants open <!-- req:sheet-0980 -->
- [x] Time formats (12h/24h, AM/PM, elapsed [h]:mm:ss) <!-- req:sheet-0142 -->
- [x] Fraction formats (up to 1/2/3 digits, halves/quarters/eighths/sixteenths/tenths/hundredths) (1/2-digit presets + preview) <!-- req:sheet-0143 -->
- [ ] Fraction formats (up to 1/2/3 digits, halves/quarters/eighths/sixteenths/tenths/hundredths) (1/2-digit presets + preview; fixed-denominator variants open): remaining part — Remaining: fixed-denominator variants open <!-- req:sheet-0981 -->
- [x] Scientific notation formats <!-- req:sheet-0144 -->
- [x] Text format (numbers stored as text, leading zeros preserved) (@ pattern) <!-- req:sheet-0145 -->
- [x] Special formats (ZIP code, ZIP+4, phone number, SSN, locale specials) (ZIP + phone presets; SSN/locale specials via custom pattern) <!-- req:sheet-0146 -->
- [x] Negative number styles (minus, parentheses, red, red parentheses) <!-- req:sheet-0147 -->
- [ ] Format Cells dialog: Number tab with sample preview <!-- req:sheet-0148 -->
- [ ] General format auto-detection (numbers, dates, times, %, fractions, scientific entered as text) <!-- req:sheet-0149 -->
- [ ] Numbers stored as text warning + convert to number <!-- req:sheet-0150 -->
- [ ] 15-digit precision display, floating point behaviour matching Excel <!-- req:sheet-0151 -->
- [x] Date system 1900 (incl. fictitious 1900-02-29) and 1904 date systems (1900 incl. serial-60 handling in preview) <!-- req:sheet-0152 -->
- [ ] Date system 1900 (incl. fictitious 1900-02-29) and 1904 date systems (1900 incl. serial-60 handling in preview; 1904 open): remaining part — Remaining: 1904 open <!-- req:sheet-0982 -->

### Styles <!-- req:sheet-0153 -->

- [x] Conditional Formatting entry point (see dedicated section) (Names & rules section; checked) <!-- req:sheet-0154 -->
- [x] Format as Table gallery (light/medium/dark table styles) (Light 1-21/Medium 1-28/Dark 1-11, header/total/banded rows+columns/first+last column/filter buttons; bound Table object with structured references is the Insert > Tables slice) <!-- req:sheet-0155 -->
- [x] Custom table styles (create/modify/delete, banded row/col definitions) (workbook tableStyles, applied by name with the same options) <!-- req:sheet-0156 -->
- [x] Cell Styles gallery (Good/Bad/Neutral, input, calculation, check cell, linked cell, headings, titles, totals, accent styles, etc.) (built-in catalogue + sidebar gallery with preview swatches) <!-- req:sheet-0157 -->
- [ ] Cell Styles gallery (Good/Bad/Neutral, input, calculation, check cell, linked cell, headings, titles, totals, accent styles, etc.) (built-in catalogue + sidebar gallery with preview swatches; theme-driven recolouring open in Themes & Styles): remaining part — Remaining: theme-driven recolouring open in Themes & Styles <!-- req:sheet-1020 -->
- [x] Apply/modify/duplicate/delete cell styles (sheet.applyCellStyle/upsertCellStyle/duplicateCellStyle/deleteCellStyle; modify re-materialises onto assigned cells, delete keeps direct formatting, Normal delete-proof) <!-- req:sheet-0158 -->
- [x] New cell style from selection (font, fill, border, number format, alignment, protection) (sheet.cellStyleFromSelection captures slice-11 attributes; protection flags stored on the definition, enforcement in Protection section) <!-- req:sheet-0159 -->
- [x] Merge styles from another workbook (sheet.mergeCellStyles, explicit skip/overwrite/rename conflict policy with per-style report) <!-- req:sheet-0160 -->
- [ ] PivotTable styles gallery + custom pivot styles <!-- req:sheet-0161 -->
- [ ] Slicer styles, timeline styles, chart styles (see respective sections) <!-- req:sheet-0162 -->

### Cells <!-- req:sheet-0163 -->

- [x] Insert cells (shift right / shift down) (sheet.insertCells, band-only shift + reference rewriting) <!-- req:sheet-0164 -->
- [x] Insert rows / columns (single and multiple, at selection) (sheet.insertRows/insertColumns by range) <!-- req:sheet-0165 -->
- [x] Insert sheet (before/after, from template) (sheet.insertSheet before/after) <!-- req:sheet-0166 -->
- [ ] Insert sheet (before/after, from template) (sheet.insertSheet before/after; from-template open): remaining part — Remaining: from-template open <!-- req:sheet-0983 -->
- [x] Delete cells (shift left / shift up) (sheet.deleteCells) <!-- req:sheet-0167 -->
- [x] Delete rows / columns (sheet.deleteRows/deleteColumns, #REF! semantics) <!-- req:sheet-0168 -->
- [x] Delete sheet (with confirm if data present) (sheet.deleteSheet, references #REF!) <!-- req:sheet-0169 -->
- [ ] Delete sheet (with confirm if data present) (sheet.deleteSheet, references #REF!; confirm dialog open): remaining part — Remaining: confirm dialog open <!-- req:sheet-0984 -->
- [x] Clear All / Clear Formats / Clear Contents / Clear Comments / Clear Hyperlinks (sheet.clearRange all/formats/contents; hyperlinks removable since) <!-- req:sheet-0170 -->
- [ ] Clear All / Clear Formats / Clear Contents / Clear Comments / Clear Hyperlinks: remaining part — Remaining: comments open — no comment model yet <!-- req:sheet-1016 -->
- [x] Row height dialog + AutoFit row height (double-click boundary) (sheet.rowHeight pt + AutoFit estimate) <!-- req:sheet-0171 -->
- [ ] Row height dialog + AutoFit row height (double-click boundary) (sheet.rowHeight pt + AutoFit estimate; double-click boundary open): remaining part — Remaining: double-click boundary open <!-- req:sheet-0985 -->
- [x] Column width dialog + AutoFit column width (sheet.columnWidth units + AutoFit from longest line) <!-- req:sheet-0172 -->
- [ ] Default column width setting <!-- req:sheet-0173 -->
- [x] Hide/unhide rows, columns (sheet.setHidden) <!-- req:sheet-0174 -->
- [x] Hide/unhide sheet, very-hidden sheet state (sheet.sheetHidden, last-visible guard, xlsx state round-trip) <!-- req:sheet-0175 -->
- [x] Rename sheet (double-click tab, dialog) (sheet.renameSheet, Excel name rules + prefix rewriting) <!-- req:sheet-0176 -->
- [ ] Rename sheet (double-click tab, dialog) (sheet.renameSheet, Excel name rules + prefix rewriting; double-click tab open): remaining part — Remaining: double-click tab open <!-- req:sheet-0986 -->
- [x] Move or Copy sheet (within workbook, to new/other workbook, create copy) (sheet.moveSheet/copySheet within workbook, self-refs follow copy) <!-- req:sheet-0177 -->
- [ ] Move or Copy sheet (within workbook, to new/other workbook, create copy) (sheet.moveSheet/copySheet within workbook, self-refs follow copy; other-workbook open): remaining part — Remaining: other-workbook open <!-- req:sheet-0987 -->
- [x] Sheet tab color (sheet.sheetTabColor + xlsx tabColor round-trip) <!-- req:sheet-0178 -->
- [ ] Protect sheet entry point (see Protection) <!-- req:sheet-0179 -->
- [ ] Lock/unlock cells entry point <!-- req:sheet-0180 -->
- [ ] Sheet tab navigation: scroll buttons, right-click sheet list, Ctrl+PageUp/PageDown <!-- req:sheet-0181 -->
- [x] Insert/delete rows/columns updates formulas, references, charts, pivots, named ranges correctly (formulas cross-sheet, defined names, merges, CF/DV/AutoFilter, freeze) <!-- req:sheet-0182 -->
- [ ] Insert/delete rows/columns updates formulas, references, charts, pivots, named ranges correctly: remaining part — Remaining: charts/pivots open — no chart model yet <!-- req:sheet-1017 -->

### Editing <!-- req:sheet-0183 -->

- [x] AutoSum (SUM) with smart range detection (contiguous numbers above, else left) <!-- req:sheet-0184 -->
- [x] AutoSum dropdown: Average, Count Numbers, Max, Min, More Functions (AVERAGE/COUNT/MAX/MIN; More Functions is Insert Function) <!-- req:sheet-0185 -->
- [x] Fill Down (Ctrl+D), Fill Right (Ctrl+R) (sheet.fill with reference adjustment) <!-- req:sheet-0186 -->
- [x] Fill Up, Fill Left <!-- req:sheet-0187 -->
- [ ] Fill Across Sheets (all/contents/formats) <!-- req:sheet-0188 -->
- [x] Series fill (linear, growth, date units, trend, step/stop values) (linear/growth/date day-weekday-month-year, step + stop) <!-- req:sheet-0189 -->
- [ ] Series fill (linear, growth, date units, trend, step/stop values) (linear/growth/date day-weekday-month-year, step + stop; trend open): remaining part — Remaining: trend open <!-- req:sheet-0988 -->
- [ ] Justify fill (redistribute text across width) <!-- req:sheet-0190 -->
- [ ] Flash Fill (Ctrl+E) pattern extraction <!-- req:sheet-0191 -->
- [ ] Fill handle drag: copy, series, months/weekdays, formulas, formatting only / without formatting options <!-- req:sheet-0192 -->
- [ ] Clear (see Cells) <!-- req:sheet-0193 -->
- [x] Sort & Filter entry points (see Data) (Sort & filter sidebar section) <!-- req:sheet-0194 -->
- [x] Find (Ctrl+F): find all/next, by value/formula/comment, match case/entire cell, within sheet/workbook, search by rows/columns, formats search (sheet.find find-all values/formulas, match case, entire cell, sheet/workbook scope, rows/columns order, Excel wildcards) <!-- req:sheet-0195 -->
- [ ] Find (Ctrl+F): find all/next, by value/formula/comment, match case/entire cell, within sheet/workbook, search by rows/columns, formats search: remaining part — Remaining: comment/format search open — no comment model yet <!-- req:sheet-1018 -->
- [x] Replace (Ctrl+H): replace/replace all, format replacement (sheet.replace all/single-cell in values or formulas with type coercion) <!-- req:sheet-0196 -->
- [ ] Replace (Ctrl+H): replace/replace all, format replacement (sheet.replace all/single-cell in values or formulas with type coercion; format replacement open): remaining part — Remaining: format replacement open <!-- req:sheet-0989 -->
- [x] Go To (Ctrl+G/F5): reference, named ranges (sheet.goTo resolves A1, ranges, Sheet!A1, quoted sheet names, defined names) <!-- req:sheet-0197 -->
- [x] Go To Special: comments, constants, formulas (number/text/logical/error), blanks, current region/array, objects, row/column differences, precedents/dependents, last cell, visible cells only, conditional formats, data validation (sheet.goToSpecial constants/formulas type-filtered, blanks, current region, row/column differences, precedents/dependents, last cell, conditional-format and validation coverage) <!-- req:sheet-0198 -->
- [ ] Go To Special: comments, constants, formulas (number/text/logical/error), blanks, current region/array, objects, row/column differences, precedents/dependents, last cell, visible cells only, conditional formats, data validation (sheet.goToSpecial constants/formulas type-filtered, blanks, current region, row/column differences, precedents/dependents, last cell, conditional-format and validation coverage; comments/objects/visible-only open): remaining part — Remaining: comments/objects/visible-only open <!-- req:sheet-0990 -->
- [ ] Select All (Ctrl+A, corner button; current region first press) <!-- req:sheet-0199 -->
- [ ] Select row/column (header click, Shift+Space, Ctrl+Space) <!-- req:sheet-0200 -->
- [ ] Select range by drag, Shift+click, Shift+arrows, Ctrl+Shift+arrows to edge <!-- req:sheet-0201 -->
- [ ] Non-contiguous selection (Ctrl+click/drag) <!-- req:sheet-0202 -->
- [ ] Name Box: show address, type reference/name to navigate, define name <!-- req:sheet-0203 -->
- [ ] Formula bar: edit, expand/collapse, insert function (fx), cancel/enter buttons <!-- req:sheet-0204 -->
- [ ] In-cell editing (F2, double-click), edit mode vs enter mode arrow behaviour <!-- req:sheet-0205 -->
- [ ] AutoComplete for text entries in column <!-- req:sheet-0206 -->
- [ ] Pick from drop-down list (Alt+Down) of column entries <!-- req:sheet-0207 -->
- [ ] AutoCorrect (capitalisation, replace text as you type, exceptions) <!-- req:sheet-0208 -->
- [ ] Undo (Ctrl+Z) multi-level with history dropdown <!-- req:sheet-0209 -->
- [ ] Redo / Repeat (Ctrl+Y, F4 repeat last action) <!-- req:sheet-0210 -->
- [ ] Enter data with Enter/Tab/Shift+Enter/Shift+Tab direction, Enter moves selection setting <!-- req:sheet-0211 -->
- [ ] Alt+Enter line break in cell <!-- req:sheet-0212 -->
- [ ] Ctrl+Enter fill selection with entry/formula <!-- req:sheet-0213 -->
- [ ] Ctrl+; insert current date, Ctrl+Shift+; current time <!-- req:sheet-0214 -->
- [ ] Data entry validation prompts while typing (see Data Validation) <!-- req:sheet-0215 -->
- [ ] Drag-and-drop move/copy cells (edge drag, Ctrl for copy, Shift for insert) <!-- req:sheet-0216 -->
- [ ] Right-click context menus (cell, row, column, sheet tab, object) matching Excel items <!-- req:sheet-0217 -->
- [ ] Mini toolbar on selection/right-click (font, size, bold, fill, borders, alignment, merge, number format) <!-- req:sheet-0218 -->

## Insert <!-- req:sheet-0219 -->

### Tables <!-- req:sheet-0220 -->

- [x] Insert Table (Ctrl+T/Ctrl+L) from selection, headers checkbox (sheet.createTable, hasHeaders inserts Column1… row, blank/duplicate headers repaired, overlap/merged refused) <!-- req:sheet-0221 -->
- [ ] Insert Table (Ctrl+T/Ctrl+L) from selection, headers checkbox (sheet.createTable, hasHeaders inserts Column1… row, blank/duplicate headers repaired, overlap/merged refused; Ctrl+T grid keybinding open): remaining part — Remaining: Ctrl+T grid keybinding open <!-- req:sheet-0991 -->
- [x] Table name, resize table, convert to range (rename rewrites structured refs workbook-wide, resize re-derives columns, convert keeps formatting/values) <!-- req:sheet-0222 -->
- [x] Table style options: header row, total row, banded rows/columns, first/last column emphasis, filter buttons (bound to the Table object, total-row toggle inserts/removes the row, slice-12 gallery styles) <!-- req:sheet-0223 -->
- [x] Total row aggregate dropdown per column (sum, average, count, etc., custom formula) (SUBTOTAL 101-110 structured formulas, label, custom) <!-- req:sheet-0224 -->
- [x] Structured references (Table[Column], [@Column], [#Totals], [#Headers], [#All], [#Data], special item specifiers) (calc expansion incl. [[#Data],[Col]], [Col1]:[Col2], [@[Col]], escaped names, unknown → #REF!) <!-- req:sheet-0225 -->
- [x] Calculated columns (formula auto-fill, exceptions flagged) (sheet.setCalculatedColumn fills data rows, differing cells reported as exceptions) <!-- req:sheet-0226 -->
- [ ] Table auto-expansion when typing adjacent/below <!-- req:sheet-0227 -->
- [x] Remove duplicates from table (sheet.removeTableDuplicates by chosen/all columns, compacts + shrinks) <!-- req:sheet-0228 -->
- [ ] Insert/delete table rows/columns from context menu <!-- req:sheet-0229 -->
- [ ] Summarize with PivotTable from table <!-- req:sheet-0230 -->
- [ ] Insert slicer for table <!-- req:sheet-0231 -->
- [ ] Export table to SharePoint/external list concept (publish table) <!-- req:sheet-0232 -->
- [ ] Table design tab contextual ribbon <!-- req:sheet-0233 -->

### Illustrations <!-- req:sheet-0234 -->

- [ ] Insert Pictures (file, stock images, online pictures) <!-- req:sheet-0235 -->
- [ ] Insert Icons (icon library, recolor/resize) <!-- req:sheet-0236 -->
- [ ] Insert 3D Models (rotate, pan, zoom views) <!-- req:sheet-0237 -->
- [ ] SmartArt graphics (list, process, cycle, hierarchy, relationship, matrix, pyramid, picture) with text pane and layouts/styles <!-- req:sheet-0238 -->
- [ ] Shapes: lines, rectangles, basic shapes, block arrows, equation shapes, flowchart, stars/banners, callouts <!-- req:sheet-0239 -->
- [ ] Shape fill/outline/effects, shape styles gallery <!-- req:sheet-0240 -->
- [ ] Edit shape points, change shape, merge shapes (union/combine/fragment/intersect/subtract) <!-- req:sheet-0241 -->
- [ ] Text inside shapes, text box in shape formatting <!-- req:sheet-0242 -->
- [ ] Screenshot insertion (available windows, screen clipping) <!-- req:sheet-0243 -->
- [ ] Image formatting: crop (incl. crop to shape/aspect), compress, reset, corrections (brightness/contrast/sharpness), color (saturation/tone/recolor), artistic effects <!-- req:sheet-0244 -->
- [ ] Remove background from picture <!-- req:sheet-0245 -->
- [ ] Alt text for images/shapes/charts <!-- req:sheet-0246 -->
- [ ] Arrange: bring forward/send backward/to front/to back, selection pane <!-- req:sheet-0247 -->
- [ ] Align/distribute objects (left/center/right/top/middle/bottom, distribute horizontally/vertically) <!-- req:sheet-0248 -->
- [ ] Group/ungroup objects, rotate/flip <!-- req:sheet-0249 -->
- [ ] Object anchoring: move/size with cells options, print object toggle, locked <!-- req:sheet-0250 -->
- [ ] Insert image in cell (place in cell, rich value image) <!-- req:sheet-0251 -->
- [ ] Camera tool (linked picture of range) <!-- req:sheet-0252 -->

### Charts (all types) <!-- req:sheet-0253 -->

- [x] Recommended Charts (shape heuristics + sidebar picker) <!-- req:sheet-0254 -->
- [ ] Column: clustered, stacked, 100% stacked; 3-D variants (clustered/stacked/100% done; 3-D + xlsx round-trip open) <!-- req:sheet-0255 -->
- [ ] Bar: clustered, stacked, 100% stacked; 3-D variants (clustered/stacked/100% done; 3-D open) <!-- req:sheet-0256 -->
- [ ] Line: plain, stacked, 100% stacked, with markers variants; 3-D line (plain/markers/stacked/100% done; 3-D open) <!-- req:sheet-0257 -->
- [ ] Area: plain, stacked, 100% stacked; 3-D variants (plain/stacked/100% done; 3-D open) <!-- req:sheet-0258 -->
- [ ] Pie: pie, 3-D pie, pie of pie, bar of pie, doughnut (pie + doughnut done; 3-D/pie-of-pie/bar-of-pie open) <!-- req:sheet-0259 -->
- [ ] Scatter: scatter, scatter with smooth lines/markers, straight lines/markers (scatter/lines/smooth types + markers; true XY axis pairing open) <!-- req:sheet-0260 -->
- [ ] Bubble, 3-D bubble <!-- req:sheet-0261 -->
- [ ] Stock: high-low-close, open-high-low-close, volume variants <!-- req:sheet-0262 -->
- [ ] Surface: 3-D surface, wireframe, contour, wireframe contour <!-- req:sheet-0263 -->
- [ ] Radar: radar, radar with markers, filled radar <!-- req:sheet-0264 -->
- [ ] Treemap <!-- req:sheet-0265 -->
- [ ] Sunburst <!-- req:sheet-0266 -->
- [ ] Histogram, Pareto (sorted histogram + cumulative line) (slice: histogram/Pareto chart types with server-side Sturges bins, bin shares, Pareto cumulative share/line; bin-width/overflow settings + xlsx round-trip open) <!-- req:sheet-0267 -->
- [ ] Box and Whisker <!-- req:sheet-0268 -->
- [ ] Waterfall <!-- req:sheet-0269 -->
- [ ] Funnel <!-- req:sheet-0270 -->
- [ ] Map chart (filled map, region/country/state geography) <!-- req:sheet-0271 -->
- [ ] Combo charts (column+line, secondary axis, custom combination dialog) <!-- req:sheet-0272 -->
- [ ] PivotChart (see PivotTables/PivotCharts) <!-- req:sheet-0273 -->
- [ ] Chart styles gallery, change colors (colorful/monochromatic palettes) (colorful/monochromatic theme palettes + per-series colour; styles gallery open) <!-- req:sheet-0274 -->
- [ ] Chart elements: title, axis titles, legend, data labels, data table, gridlines (major/minor), error bars, trendline (title/axis titles/legend/labels/major gridlines/error bars/trendline; data table + minor gridlines open) <!-- req:sheet-0275 -->
- [ ] Quick Layout gallery <!-- req:sheet-0276 -->
- [x] Add/remove data series, select data dialog (range, series name/values, category labels) (sidebar select-data + sheet.addChartSeries/removeChartSeries/setChartSeries) <!-- req:sheet-0277 -->
- [x] Switch row/column data orientation (sheet.switchChartRowColumn re-derives from source range) <!-- req:sheet-0278 -->
- [ ] Change chart type (whole chart and per-series) (whole-chart type change; per-series/combo open) <!-- req:sheet-0279 -->
- [ ] Move chart (to new chart sheet, to object in sheet) (anchor row/column/width/height adjustable; chart sheet + grid rendering open) <!-- req:sheet-0280 -->
- [ ] Axis formatting: bounds, units, tick marks/labels, number format, log scale, date axis, text axis, reverse order, crosses (bounds/major unit/log/reverse + nice ticks; tick marks/number format/date axis/crosses open) <!-- req:sheet-0281 -->
- [ ] Data labels: value, category, series, percentage, leader lines, custom text, number format, position (value/category/series/percent + position stored; leader-line rendering/custom text/number format open) <!-- req:sheet-0282 -->
- [ ] Data points individual formatting, vary colors by point/slice (pie/doughnut vary by point; per-point formatting open) <!-- req:sheet-0283 -->
- [ ] Trendlines: linear, exponential, logarithmic, polynomial, power, moving average; equation + R² display, forecast forward/backward, intercept (all six types + equation/R²/forecast; set-intercept open) <!-- req:sheet-0284 -->
- [ ] Error bars: fixed, percentage, standard deviation/error, custom values, direction/end style (fixed/percentage/SD/SE computed; custom values/direction/end style open) <!-- req:sheet-0285 -->
- [ ] Up/down bars, high-low lines, drop lines, series lines <!-- req:sheet-0286 -->
- [ ] Gap width / series overlap, explosion of pie slices, doughnut hole size/angle (gap width/overlap/hole size/first-slice angle; slice explosion open) <!-- req:sheet-0287 -->
- [ ] Chart area / plot area fill, border, effects <!-- req:sheet-0288 -->
- [ ] 3-D rotation, perspective, depth, floor/walls formatting <!-- req:sheet-0289 -->
- [ ] Format pane for every chart element (fill, line, effects, size & properties) <!-- req:sheet-0290 -->
- [ ] Chart filters (show/hide series/categories from chart) (series hidden flag honoured in computation; filter UI open) <!-- req:sheet-0291 -->
- [x] Hidden/empty cell handling in charts (show hidden data, gaps vs zero vs span) <!-- req:sheet-0292 -->
- [ ] Chart templates (.crtx save/apply) <!-- req:sheet-0293 -->
- [ ] Alt text, chart title linked to cell (title linked to cell done; alt text open) <!-- req:sheet-0294 -->
- [ ] Animation on chart data change (where Excel does) <!-- req:sheet-0295 -->
- [ ] Copy chart as image / paste into other apps preserving fidelity <!-- req:sheet-0296 -->

### Sparklines <!-- req:sheet-0297 -->

- [ ] Line sparklines <!-- req:sheet-0298 -->
- [ ] Column sparklines <!-- req:sheet-0299 -->
- [ ] Win/Loss sparklines <!-- req:sheet-0300 -->
- [ ] Sparkline data range / location range editing, grouped editing <!-- req:sheet-0301 -->
- [ ] High/low/first/last/negative/marker points toggles and colors <!-- req:sheet-0302 -->
- [ ] Sparkline style gallery, marker color, line weight/color <!-- req:sheet-0303 -->
- [ ] Axis options: automatic, same for all, custom min/max, date axis, reverse <!-- req:sheet-0304 -->
- [ ] Hidden/empty cell handling for sparklines <!-- req:sheet-0305 -->
- [ ] Clear sparklines / clear group <!-- req:sheet-0306 -->
- [ ] Ungroup/regroup sparklines <!-- req:sheet-0307 -->

### Filters, Slicers, Timelines <!-- req:sheet-0308 -->

- [ ] Insert Slicer for table/pivot (multi-field) <!-- req:sheet-0309 -->
- [ ] Slicer buttons, multi-select mode, clear filter <!-- req:sheet-0310 -->
- [ ] Slicer settings: caption, hide items with no data, sort order, custom lists <!-- req:sheet-0311 -->
- [ ] Slicer styles gallery + custom slicer styles <!-- req:sheet-0312 -->
- [ ] Slicer columns count, button height/width, size/position <!-- req:sheet-0313 -->
- [ ] Report connections (slicer controls multiple pivots/tables) <!-- req:sheet-0314 -->
- [ ] Insert Timeline for pivot date fields <!-- req:sheet-0315 -->
- [ ] Timeline levels (years/quarters/months/days), range selection drag <!-- req:sheet-0316 -->
- [ ] Timeline styles, caption, scrollbar, selection label <!-- req:sheet-0317 -->
- [ ] Timeline report connections <!-- req:sheet-0318 -->

### Links <!-- req:sheet-0319 -->

- [x] Insert hyperlink to existing file/web page (address, display text, screen tip) (sheet.setHyperlink web/file, www. normalisation, dangerous schemes refused, xlsx round-trip) <!-- req:sheet-0320 -->
- [x] Hyperlink to place in document (sheet/cell, defined name) (quoted sheet names, bare refs, defined names validated; xlsx #Sheet!A1) <!-- req:sheet-0321 -->
- [x] Hyperlink to new document (newDocument kind; following creates a blank workbook under that name; xlsx exports as file link) <!-- req:sheet-0322 -->
- [x] Hyperlink to e-mail address (subject) (mailto with subject, xlsx round-trip) <!-- req:sheet-0323 -->
- [x] Edit/remove hyperlink, open hyperlink (Ctrl+click) (edit replaces intersecting link, remove keeps text, follow from sidebar list) <!-- req:sheet-0324 -->
- [ ] Edit/remove hyperlink, open hyperlink (Ctrl+click) (edit replaces intersecting link, remove keeps text, follow from sidebar list; Ctrl+click in Univer grid open): remaining part — Remaining: Ctrl+click in Univer grid open <!-- req:sheet-0992 -->
- [x] HYPERLINK function rendering and navigation (evaluates to friendly name, listed + resolvable like inserted links) <!-- req:sheet-0325 -->
- [ ] HYPERLINK function rendering and navigation (evaluates to friendly name, listed + resolvable like inserted links; grid link styling of formula cells open): remaining part — Remaining: grid link styling of formula cells open <!-- req:sheet-0993 -->
- [ ] Auto-hyperlink detection for URLs/emails while typing (sheet.detectHyperlinks converts existing URL/e-mail cells; typing-time grid detection open) <!-- req:sheet-0326 -->
- [x] Follow hyperlink to external workbook cell (Book.xlsx#Sheet!A1 and [Book.xlsx]Sheet!A1 resolve to external-workbook action) <!-- req:sheet-0327 -->
- [ ] Follow hyperlink to external workbook cell (Book.xlsx#Sheet!A1 and [Book.xlsx]Sheet!A1 resolve to external-workbook action; opening that file in Sheet open): remaining part — Remaining: opening that file in Sheet open <!-- req:sheet-0994 -->

### Text <!-- req:sheet-0328 -->

- [ ] Text Box (horizontal/vertical), draw text box <!-- req:sheet-0329 -->
- [ ] Header & Footer insertion (see Page Layout/Printing) <!-- req:sheet-0330 -->
- [ ] WordArt styles, text effects (shadow, reflection, glow, bevel, 3-D rotation, transform/warp) <!-- req:sheet-0331 -->
- [ ] Signature Line insertion <!-- req:sheet-0332 -->
- [ ] Object insertion (OLE embedded/linked objects, create from file, display as icon) <!-- req:sheet-0333 -->
- [ ] Equation editor (structures: fraction, script, radical, integral, large operator, bracket, function, accent, limit/log, operator, matrix; symbols palette) <!-- req:sheet-0334 -->
- [ ] Symbol insertion (see Symbols) <!-- req:sheet-0335 -->
- [ ] Date/time field insertion in headers/footers <!-- req:sheet-0336 -->
- [ ] Text box formatting: fill, outline, effects, internal margins, autofit, columns, text direction/alignment <!-- req:sheet-0337 -->

### Symbols <!-- req:sheet-0338 -->

- [x] Symbol dialog (font subsets, recently used, character code insert) (subset catalogue, search by name/char/U+code, recently used per workbook, insert append/replace) <!-- req:sheet-0339 -->
- [x] Special characters (copyright, trademark, paragraph, etc.) (legal subset © ® ™ § ¶ † ‡) <!-- req:sheet-0340 -->
- [x] Emoji insertion (Win+. equivalent picker) (emoji subset in symbol picker) <!-- req:sheet-0341 -->

## Draw <!-- req:sheet-0342 -->

- [ ] Draw with touch/mouse toggle <!-- req:sheet-0343 -->
- [ ] Pens: ballpoint pen, pencil, highlighter (color/thickness picker) <!-- req:sheet-0344 -->
- [ ] Add pen, custom pen colors <!-- req:sheet-0345 -->
- [ ] Eraser (stroke eraser, segment eraser) <!-- req:sheet-0346 -->
- [ ] Lasso select ink <!-- req:sheet-0347 -->
- [ ] Convert ink to shape (Ink to Shape) <!-- req:sheet-0348 -->
- [ ] Convert ink to math equation (Ink to Math) <!-- req:sheet-0349 -->
- [ ] Ink replay <!-- req:sheet-0350 -->
- [ ] Ink annotations anchored to cells, move/resize ink objects <!-- req:sheet-0351 -->
- [ ] Ink formatting (color, thickness) after drawing <!-- req:sheet-0352 -->
- [ ] Ruler overlay for straight lines <!-- req:sheet-0353 -->
- [ ] Draw and hold to snap shape (where applicable) <!-- req:sheet-0354 -->
- [ ] Ink to text / handwriting recognition entry <!-- req:sheet-0355 -->

## Page Layout <!-- req:sheet-0356 -->

### Themes <!-- req:sheet-0357 -->

- [x] Theme gallery, apply theme to workbook (24 built-in themes with swatch previews, apply recolours/refonts workbook) <!-- req:sheet-0358 -->
- [x] Theme colors picker + custom theme colors (12 slots via shared colour picker, tint/shade steps resolvable server-side) <!-- req:sheet-0359 -->
- [x] Theme fonts picker + custom theme fonts (major/minor pair from font catalogue) <!-- req:sheet-0360 -->
- [x] Theme effects picker (Office/Subtle/Moderate/Intense effect style sets in theme part) <!-- req:sheet-0361 -->
- [x] Save current theme (.thmx), browse for themes (named custom themes on workbook, .thmx export/import server-side) <!-- req:sheet-0362 -->
- [x] Theme applied consistently to cells, tables, charts, shapes, pivots (slot/tint colours + major/minor fonts remap across cells, styles, rules, table styles, tab colours) <!-- req:sheet-0363 -->
- [ ] Theme applied consistently to cells, tables, charts, shapes, pivots: remaining part — Remaining: theme part in xlsx themes charts/shapes/pivots in Excel — no drawing model yet <!-- req:sheet-1019 -->

### Page Setup <!-- req:sheet-0364 -->

- [x] Margins presets (normal, wide, narrow) + custom margins dialog (presets + custom inches, header/footer inside top/bottom validated, xlsx round-trip) <!-- req:sheet-0365 -->
- [x] Orientation portrait/landscape (sidebar Page group, xlsx round-trip) <!-- req:sheet-0366 -->
- [x] Paper size (Letter, A4, Legal, Tabloid, etc.) (14-size catalogue with Excel codes, xlsx round-trip) <!-- req:sheet-0367 -->
- [x] Print area set/clear (multiple ranges each on own page, xlsx Print_Area defined name round-trip) <!-- req:sheet-0368 -->
- [x] Print titles (repeat rows at top, repeat columns at left) (set/clear per axis, xlsx round-trip) <!-- req:sheet-0369 -->
- [x] Page breaks: insert/remove manual breaks, reset all breaks (row breaks share slice-14 outline store, column breaks injected into sheet XML on export; both round-trip) <!-- req:sheet-0370 -->
- [x] Background picture for sheet (screen only) (sheet.setBackgroundPicture: PNG/JPEG/GIF/BMP validated by magic bytes + 8 MiB cap, tiled preview + delete in Page Setup sidebar, copy-page-setup carries it, xlsx `<picture>`/media-part round-trip) <!-- req:sheet-0371 -->
- [ ] Background picture for sheet (screen only) (sheet.setBackgroundPicture: PNG/JPEG/GIF/BMP validated by magic bytes + 8 MiB cap, tiled preview + delete in Page Setup sidebar, copy-page-setup carries it, xlsx `<picture>`/media-part round-trip; Univer grid tiling open): remaining part — Remaining: Univer grid tiling open <!-- req:sheet-0995 -->
- [x] Print titles / headings toggle (row/col headings), gridlines print toggle (printHeadings/printGridlines flags, xlsx round-trip) <!-- req:sheet-0372 -->
- [x] Page Setup dialog: page, margins, header/footer, sheet tabs (sidebar section with the four dialog groups) <!-- req:sheet-0373 -->
- [x] Scaling: adjust to % normal size; fit to N pages wide x tall (scale 10-400% or fit W×H with 0 = as many as needed, xlsx round-trip) <!-- req:sheet-0374 -->
- [x] Page order (down then over / over then down) (xlsx round-trip) <!-- req:sheet-0375 -->
- [x] First page number setting (blank = automatic, xlsx round-trip) <!-- req:sheet-0376 -->
- [x] Header/footer content: page number, total pages, date, time, file path/name, sheet name, picture, font formatting, different first page, different odd/even (odd/even/first strings in Excel code form, server renderer expands &P/&N/&D/&T/&F/&A/&Z/&L/&C/&R, picture reported + font codes preserved in storage and stripped in text render; xlsx round-trip) <!-- req:sheet-0377 -->
- [x] Sheet properties: print gridlines/headings, black & white, draft quality, comments printing, cell errors display (plus centre horizontally/vertically, xlsx round-trip) <!-- req:sheet-0378 -->
- [x] Copy page setup to other sheets (group sheets behaviour) (named sheets or all others, print area/titles/breaks copy too) <!-- req:sheet-0379 -->

### Scale to Fit / Sheet Options <!-- req:sheet-0380 -->

- [x] Width/height fit controls in ribbon (fit width/height controls in Page setup sidebar section) <!-- req:sheet-0381 -->
- [x] Scale percentage control (scale % control switches out of fit mode) <!-- req:sheet-0382 -->
- [x] Gridlines view toggle, headings view toggle (also View tab) (stored per sheet + xlsx sheetView round-trip) <!-- req:sheet-0383 -->
- [ ] Gridlines view toggle, headings view toggle (also View tab) (stored per sheet + xlsx sheetView round-trip; Univer grid honouring them open): remaining part — Remaining: Univer grid honouring them open <!-- req:sheet-0996 -->
- [ ] Arrange objects (bring/send, selection pane, align, group, rotate) — Page Layout group <!-- req:sheet-0384 -->

## Formulas <!-- req:sheet-0385 -->

### Function Library (by category) <!-- req:sheet-0386 -->

Slice 5 landed broad coverage across Math & Trig, Statistical, Text, Date & Time, Lookup, Financial, Engineering, Information and Database categories (.agents/requirements/sheet-functions.md); boxes below stay open until each full category list is complete (distributions/tests, securities, cube/web, dynamic-array spill and LAMBDA remain). <!-- req:sheet-0387 -->

- [x] Insert Function dialog (search, category browse, argument help) (sidebar section, catalogue search/category, signature+description, insert into cell; sheet.functionCatalogue auto-MCP) <!-- req:sheet-0388 -->
- [ ] AutoSum / Recently Used / Financial / Logical / Text / Date & Time / Lookup & Reference / Math & Trig / More Functions menus <!-- req:sheet-0389 -->
- [ ] Function argument dialog (per-argument inputs, live result, help link) <!-- req:sheet-0390 -->
- [ ] Formula AutoComplete (function names, defined names, structured references, argument tooltips) <!-- req:sheet-0391 -->
- [ ] Math & Trig: SUM, SUMIF, SUMIFS, SUMPRODUCT, SUBTOTAL, AGGREGATE, PRODUCT, SUMSQ, SUMX2MY2, SUMX2PY2, SUMXMY2 <!-- req:sheet-0392 -->
- [ ] Math & Trig: ROUND, ROUNDUP, ROUNDDOWN, MROUND, CEILING/CEILING.MATH/CEILING.PRECISE, FLOOR/FLOOR.MATH/FLOOR.PRECISE, INT, TRUNC, EVEN, ODD, MOD, QUOTIENT, GCD, LCM, FACT, FACTDOUBLE, COMBIN, COMBINA, PERMUT, PERMUTATIONA, MULTINOMIAL, SERIESSUM <!-- req:sheet-0393 -->
- [ ] Math & Trig: ABS, SIGN, SQRT, SQRTPI, POWER, EXP, LN, LOG, LOG10, PI, RAND, RANDBETWEEN, RANDARRAY <!-- req:sheet-0394 -->
- [ ] Math & Trig: SIN, COS, TAN, ASIN, ACOS, ATAN, ATAN2, SINH, COSH, TANH, ASINH, ACOSH, ATANH, SEC, CSC, COT, SECH, CSCH, COTH, DEGREES, RADIANS <!-- req:sheet-0395 -->
- [ ] Math & Trig: MDETERM, MINVERSE, MMULT, MUNIT, ROMAN, ARABIC, BASE, DECIMAL <!-- req:sheet-0396 -->
- [ ] Statistical: AVERAGE, AVERAGEA, AVERAGEIF, AVERAGEIFS, MEDIAN, MODE.SNGL, MODE.MULT, GEOMEAN, HARMEAN, TRIMMEAN <!-- req:sheet-0397 -->
- [ ] Statistical: COUNT, COUNTA, COUNTBLANK, COUNTIF, COUNTIFS, MAX, MAXA, MAXIFS, MIN, MINA, MINIFS, LARGE, SMALL, RANK.EQ, RANK.AVG, PERCENTRANK.INC/EXC, PERCENTILE.INC/EXC, QUARTILE.INC/EXC <!-- req:sheet-0398 -->
- [ ] Statistical: STDEV.S/P, STDEVA/STDEVPA, VAR.S/P, VARA/VARPA, DEVSQ, AVEDEV, SKEW, SKEW.P, KURT <!-- req:sheet-0399 -->
- [ ] Statistical: CORREL, COVARIANCE.S/P, PEARSON, RSQ, SLOPE, INTERCEPT, STEYX, FORECAST/FORECAST.LINEAR, TREND, GROWTH, LINEST, LOGEST <!-- req:sheet-0400 -->
- [ ] Statistical distributions: NORM.DIST/S.DIST/INV/S.INV, T.DIST/2T/RT/INV/INV.2T, F.DIST/RT/INV/INV.RT, CHISQ.DIST/RT/INV/INV.RT, BETA.DIST/INV, GAMMA.DIST/INV, GAMMALN/PRECISE, EXPON.DIST, WEIBULL.DIST, LOGNORM.DIST/INV, BINOM.DIST/RANGE/INV, NEGBINOM.DIST, POISSON.DIST, HYPGEOM.DIST, CONFIDENCE.NORM/T <!-- req:sheet-0401 -->
- [ ] Statistical tests: T.TEST, F.TEST, CHISQ.TEST, Z.TEST, PROB, FREQUENCY, PERMUT (see Math) <!-- req:sheet-0402 -->
- [ ] Logical: IF, IFS, IFERROR, IFNA, AND, OR, XOR, NOT, TRUE, FALSE, SWITCH, LET (see LAMBDA section) <!-- req:sheet-0403 -->
- [ ] Text: CONCAT, CONCATENATE, TEXTJOIN, TEXT, TEXTBEFORE, TEXTAFTER, TEXTSPLIT, VALUE, NUMBERVALUE, DOLLAR, FIXED <!-- req:sheet-0404 -->
- [ ] Text: LEFT, RIGHT, MID, LEN, FIND, SEARCH, SUBSTITUTE, REPLACE, REPT, TRIM, CLEAN, EXACT <!-- req:sheet-0405 -->
- [ ] Text: UPPER, LOWER, PROPER, CHAR, CODE, UNICHAR, UNICODE, T, BAHTTEXT, ARRAYTOTEXT, VALUETOTEXT <!-- req:sheet-0406 -->
- [ ] Text: REGEXTEST, REGEXEXTRACT, REGEXREPLACE <!-- req:sheet-0407 -->
- [ ] Date & Time: TODAY, NOW, DATE, TIME, DATEVALUE, TIMEVALUE, YEAR, MONTH, DAY, HOUR, MINUTE, SECOND, WEEKDAY, WEEKNUM, ISOWEEKNUM <!-- req:sheet-0408 -->
- [ ] Date & Time: EDATE, EOMONTH, DATEDIF, YEARFRAC, DAYS, DAYS360, NETWORKDAYS/INTL, WORKDAY/INTL <!-- req:sheet-0409 -->
- [ ] Lookup & Reference: VLOOKUP, HLOOKUP, XLOOKUP, INDEX, MATCH, XMATCH, LOOKUP (vector/array), CHOOSE, CHOOSECOLS, CHOOSEROWS <!-- req:sheet-0410 -->
- [ ] Lookup & Reference: OFFSET, INDIRECT, ADDRESS, ROW, COLUMN, ROWS, COLUMNS, AREAS, FORMULATEXT, GETPIVOTDATA, HYPERLINK, TRANSPOSE <!-- req:sheet-0411 -->
- [ ] Lookup & Reference (dynamic): FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY, TAKE, DROP, EXPAND, HSTACK, VSTACK, TOCOL, TOROW, WRAPCOLS, WRAPROWS <!-- req:sheet-0412 -->
- [ ] Financial: PV, FV, PMT, IPMT, PPMT, NPER, RATE, NPV, XNPV, IRR, XIRR, MIRR, CUMIPMT, CUMPRINC, EFFECT, NOMINAL, DOLLARDE, DOLLARFR <!-- req:sheet-0413 -->
- [ ] Financial depreciation: DB, DDB, SLN, SYD, VDB, AMORDEGRC, AMORLINC <!-- req:sheet-0414 -->
- [ ] Financial securities: PRICE, YIELD, PRICEDISC, YIELDDISC, PRICEMAT, YIELDMAT, ACCRINT, ACCRINTM, COUPDAYBS, COUPDAYS, COUPDAYSNC, COUPNCD, COUPNUM, COUPPCD, DISC, INTRATE, RECEIVED, DURATION, MDURATION, TBILLEQ, TBILLPRICE, TBILLYIELD, FVSCHEDULE <!-- req:sheet-0415 -->
- [ ] Engineering: BIN2DEC/HEX/OCT, DEC2BIN/HEX/OCT, HEX2BIN/DEC/OCT, OCT2BIN/DEC/HEX <!-- req:sheet-0416 -->
- [ ] Engineering: BITAND, BITOR, BITXOR, BITLSHIFT, BITRSHIFT, COMPLEX, IMAGINARY, IMREAL, IMABS, IMARGUMENT, IMCONJUGATE, IMCOS/COSH, IMSIN/SINH, IMTAN, IMEXP, IMLN, IMLOG10, IMLOG2, IMPOWER, IMSQRT, IMSUM, IMPRODUCT, IMDIV, IMSUB, IMSEC, IMCSC, IMCOT, IMSECH, IMCSCH, IMCOTH <!-- req:sheet-0417 -->
- [ ] Engineering: CONVERT, DELTA, GESTEP, ERF/ERF.PRECISE, ERFC/ERFC.PRECISE, BESSELI/J/K/Y <!-- req:sheet-0418 -->
- [ ] Information: CELL, INFO, ISBLANK, ISERR, ISERROR, ISEVEN, ISODD, ISFORMULA, ISLOGICAL, ISNA, ISNONTEXT, ISNUMBER, ISREF, ISTEXT, TYPE, ERROR.TYPE, NA, SHEET, SHEETS <!-- req:sheet-0419 -->
- [ ] Database: DAVERAGE, DCOUNT, DCOUNTA, DGET, DMAX, DMIN, DPRODUCT, DSTDEV, DSTDEVP, DSUM, DVAR, DVARP <!-- req:sheet-0420 -->
- [ ] Web: ENCODEURL, FILTERXML, WEBSERVICE <!-- req:sheet-0421 -->
- [ ] Cube: CUBEKPIMEMBER, CUBEMEMBER, CUBEMEMBERPROPERTY, CUBERANKEDMEMBER, CUBESET, CUBESETCOUNT, CUBEVALUE — Remaining: external OLAP/MDX execution remains. Implemented part: implemented subset: `parseCubeCall` in (connection/member/caption split, argument-count and unknown-function refusal, unit-tested); execution against the data model landed (`evaluateCubeCall` in: all seven functions, member/set resolution, CUBEVALUE filter context, CUBESET sort orders incl. by-measure, named refusals; KPI goal/status/trend refuse — no KPI model <!-- req:sheet-0422 -->
- [ ] Compatibility functions retained (BETADIST, BINOMDIST, CHIDIST, CONFIDENCE, COVAR, CRITBINOM, EXPONDIST, FDIST, FTEST, GAMMADIST, GAMMAINV, HYPGEOMDIST, LOGINV, LOGNORMDIST, MODE, NEGBINOMDIST, NORMDIST, NORMSDIST, NORMINV, NORMSINV, PERCENTILE, PERCENTRANK, POISSON, QUARTILE, RANK, STDEV, STDEVP, TDIST, TINV, TTEST, VAR, VARP, WEIBULL, ZTEST, CHISQDIST etc.) <!-- req:sheet-0423 -->
- [ ] Array constants in formulas ({1,2;3,4}), implicit intersection @ operator <!-- req:sheet-0424 -->
- [ ] Spill range reference operator (#), spill errors <!-- req:sheet-0425 -->
- [ ] Structured/table references inside formulas (see Tables) <!-- req:sheet-0426 -->
- [ ] 3-D references (Sheet1:Sheet3!A1) and their function restrictions <!-- req:sheet-0427 -->
- [ ] External workbook references ([Book.xlsx]Sheet!A1), update/refresh behaviour <!-- req:sheet-0428 -->
- [ ] Reference styles: A1 and R1C1 toggle <!-- req:sheet-0429 -->
- [ ] Relative/absolute/mixed references, F4 cycling while editing <!-- req:sheet-0430 -->
- [ ] Operators: arithmetic, comparison, concatenation &, percent %, exponent ^, unary minus precedence matching Excel <!-- req:sheet-0431 -->
- [ ] Operator precedence and parentheses exactly as Excel <!-- req:sheet-0432 -->
- [ ] Implicit type coercion rules (text/number/bool/date) matching Excel <!-- req:sheet-0433 -->

### Dynamic Arrays & LAMBDA <!-- req:sheet-0434 -->

- [ ] Dynamic array spill behaviour (results spill into adjacent empty cells) <!-- req:sheet-0435 -->
- [ ] #SPILL! when spill range blocked, spill range outline/selection <!-- req:sheet-0436 -->
- [ ] FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY (see Lookup) <!-- req:sheet-0437 -->
- [ ] LET (named variables in formula, scoped) <!-- req:sheet-0438 -->
- [ ] LAMBDA (define, call inline, store as defined name for reuse) <!-- req:sheet-0439 -->
- [ ] LAMBDA helper functions: MAP, REDUCE, SCAN, BYROW, BYCOL, MAKEARRAY, ISOMITTED <!-- req:sheet-0440 -->
- [ ] Recursion in LAMBDA with depth limits matching Excel <!-- req:sheet-0441 -->
- [ ] LAMBDA parameter optionals/defaults, argument count errors (#CALC!) <!-- req:sheet-0442 -->
- [ ] Advanced formula environment / name manager editing of LAMBDA functions <!-- req:sheet-0443 -->
- [ ] IMAGE function (image in cell from URL, alt text, sizing modes) <!-- req:sheet-0444 -->
- [ ] FIELDVALUE / rich data types (Stocks, Geography linked data types, field extraction, cards) <!-- req:sheet-0445 -->
- [ ] STOCKHISTORY function <!-- req:sheet-0446 -->
- [ ] TRANSLATE, DETECTLANGUAGE functions <!-- req:sheet-0447 -->
- [ ] CHECKBOX rich value / in-cell checkbox <!-- req:sheet-0448 -->

### Defined Names <!-- req:sheet-0449 -->

- [x] Name Manager dialog (list, filter scope, edit, delete, refers-to editing) (sidebar Name Manager) <!-- req:sheet-0450 -->
- [x] Define Name dialog (name, scope workbook/sheet, comment, refers to) <!-- req:sheet-0451 -->
- [ ] Create names from selection (top row, left column, bottom row, right column) (top row done) <!-- req:sheet-0452 -->
- [ ] Use in Formula menu (paste name into formula) <!-- req:sheet-0453 -->
- [x] Name rules validation (characters, length 255, not cell-reference-like) (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0454 -->
- [x] Sheet-scoped vs workbook-scoped name resolution/shadowing (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0455 -->
- [x] Names for constants, formulas, ranges, tables, print areas/titles (built-in names) (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0456 -->
- [x] Hidden names, name comments (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0457 -->
- [ ] Named ranges navigate via Name Box / Go To <!-- req:sheet-0458 -->
- [ ] Name errors (#NAME?) and repair when sheet/range deleted <!-- req:sheet-0459 -->
- [ ] Names survive copy/move sheet, workbook copy <!-- req:sheet-0460 -->

### Formula Auditing <!-- req:sheet-0461 -->

- [x] Trace Precedents (arrows, levels, external references icon) (server trace with levels, cross-sheet + defined-name resolution, range expansion capped) <!-- req:sheet-0462 -->
- [ ] Trace Precedents (arrows, levels, external references icon) (server trace with levels, cross-sheet + defined-name resolution, range expansion capped; sidebar list, grid arrows open): remaining part — Remaining: sidebar list, grid arrows open <!-- req:sheet-0997 -->
- [x] Trace Dependents (reverse dependency graph, levels, sidebar list) <!-- req:sheet-0463 -->
- [x] Remove arrows (all / precedents / dependents) (clears sidebar trace/evaluate state) <!-- req:sheet-0464 -->
- [x] Show Formulas toggle (Ctrl+`) (per-sheet showFormulas persisted + sidebar toggle) <!-- req:sheet-0465 -->
- [ ] Show Formulas toggle (Ctrl+`) (per-sheet showFormulas persisted + sidebar toggle; Univer grid honouring it open): remaining part — Remaining: Univer grid honouring it open <!-- req:sheet-0998 -->
- [x] Error Checking dialog (step through, help, show calculation steps, ignore, edit) (sidebar findings list, click sets audit ref, Evaluate shows steps) <!-- req:sheet-0466 -->
- [ ] Error Checking dialog (step through, help, show calculation steps, ignore, edit) (sidebar findings list, click sets audit ref, Evaluate shows steps; ignore/edit-in-place open): remaining part — Remaining: ignore/edit-in-place open <!-- req:sheet-0999 -->
- [ ] Error checking rules options (inconsistent formula, unlock cells containing formulas, empty cell refs, number as text, etc.) <!-- req:sheet-0467 -->
- [ ] Trace Error (precedent arrows to error source) <!-- req:sheet-0468 -->
- [x] Circular reference detection, status bar indicator, iteration settings (cycle detection with path in error check) <!-- req:sheet-0469 -->
- [ ] Circular reference detection, status bar indicator, iteration settings (cycle detection with path in error check; status-bar indicator + iteration settings open in Calculation): remaining part — Remaining: status-bar indicator + iteration settings open in Calculation <!-- req:sheet-1021 -->
- [x] Evaluate Formula dialog (step in/out, restart, evaluate subexpressions) (subexpression steps with live values in sidebar) <!-- req:sheet-0470 -->
- [x] Watch Window (add watches, value/formula/address live update, dockable) (workbook watches persisted, sidebar list with sheet/ref/formula/value) <!-- req:sheet-0471 -->
- [ ] Watch Window (add watches, value/formula/address live update, dockable) (workbook watches persisted, sidebar list with sheet/ref/formula/value; dockable window open): remaining part — Remaining: dockable window open <!-- req:sheet-1000 -->
- [ ] Formula view column width auto-adjust behaviour <!-- req:sheet-0472 -->
- [ ] In-cell error indicator (green triangle) + smart tag options <!-- req:sheet-0473 -->
- [x] Formula consistency / inconsistent formula in region detection (relative-pattern majority per column in error check, plus number-as-text and empty-reference findings) <!-- req:sheet-0474 -->

### Calculation <!-- req:sheet-0475 -->

- [x] Calculation options: Automatic, Automatic Except Data Tables, Manual (workbook.calculation persisted + sidebar select + xlsx calcPr; manual keeps stored values stale on auto recalc, auto-except skips TABLE cells) <!-- req:sheet-0476 -->
- [x] Calculate Now (F9), Calculate Sheet (Shift+F9), force full recalc (Ctrl+Alt+F9) (sheet.calculateNow/calculateSheet/calculateFull + sidebar buttons) <!-- req:sheet-0477 -->
- [ ] Calculate Now (F9), Calculate Sheet (Shift+F9), force full recalc (Ctrl+Alt+F9) (sheet.calculateNow/calculateSheet/calculateFull + sidebar buttons; keybindings open): remaining part — Remaining: keybindings open <!-- req:sheet-1001 -->
- [x] Iterative calculation settings (enable, max iterations, max change) (circular formulas iterate from stored values to fixed point, convergence + passes reported, xlsx iterate/iterateCount/iterateDelta) <!-- req:sheet-0478 -->
- [x] Volatile functions recalc semantics (NOW, TODAY, RAND, OFFSET, INDIRECT, CELL, INFO, etc.) (volatile detection per formula, always dirty, re-rolled every pass; OFFSET/INDIRECT/CELL/INFO evaluation itself in Function Library) <!-- req:sheet-0479 -->
- [x] Dependency tree / calc chain ordering, dirty-cell tracking (topological order + levels from direct precedents, dirty = stored vs computed, status report drives Calculate indicator) <!-- req:sheet-0480 -->
- [ ] Multi-threaded calculation (server-side parallel calc) (dependency levels reported as the parallel unit; worker-pool evaluation open) <!-- req:sheet-0481 -->
- [x] Precision as displayed option (results round to number-format decimals before dependents consume them, percent patterns scale) <!-- req:sheet-0482 -->
- [x] 1904 date system option (1,462-day epoch shift in DATE/TODAY/NOW/YEAR…/EDATE/EOMONTH + xlsx workbookPr date1904 round-trip) <!-- req:sheet-0483 -->
- [x] Data Table (What-If) recalculation integration (Data Table writes real =TABLE(row,column) body formulas; Automatic Except Data Tables skips them on auto recalc) <!-- req:sheet-0484 -->
- [x] Calculation progress / cancel for long calcs (engine progress callback per cell + AbortSignal between cells, stats report) <!-- req:sheet-0485 -->
- [ ] Calculation progress / cancel for long calcs (engine progress callback per cell + AbortSignal between cells, stats report; streaming progress to panel open): remaining part — Remaining: streaming progress to panel open <!-- req:sheet-1002 -->
- [ ] Spill/dynamic array calc in dependency order <!-- req:sheet-0486 -->
- [x] External link calculation update prompts (automatic/manual/never) (externalLinkUpdate setting + [Book] reference detection + prompt decision in status; live link refresh in Queries & Connections) <!-- req:sheet-0487 -->

## Data <!-- req:sheet-0488 -->

### Get & Transform (Power Query) <!-- req:sheet-0489 -->

- [ ] Get Data menu: from file (workbook, text/CSV, XML, JSON, PDF, folder) <!-- req:sheet-0490 -->
- [ ] Get Data from database (SQL Server, Access, Analysis Services, Oracle, MySQL, PostgreSQL, etc.) <!-- req:sheet-0491 -->
- [ ] Get Data from Azure / cloud services <!-- req:sheet-0492 -->
- [ ] Get Data from online services (SharePoint list, OData feed, web, etc.) <!-- req:sheet-0493 -->
- [ ] From Table/Range, From Picture (data from picture/OCR) <!-- req:sheet-0494 -->
- [ ] Legacy wizards (from text, from web, from SQL, MS Query, Data Connection Wizard) <!-- req:sheet-0495 -->
- [ ] Power Query Editor window (queries pane, ribbon, formula bar, step list, data preview) <!-- req:sheet-0496 -->
- [ ] M language formula editing, advanced editor <!-- req:sheet-0497 -->
- [ ] Applied steps list: add/delete/reorder/rename steps, step properties <!-- req:sheet-0498 -->
- [ ] Choose columns, remove columns, remove other columns <!-- req:sheet-0499 -->
- [ ] Keep/remove rows (top, bottom, range, duplicates, blank rows, errors) <!-- req:sheet-0500 -->
- [ ] Filter rows (equals, contains, begins/ends with, greater/less, custom, date/time filters) <!-- req:sheet-0501 -->
- [ ] Sort ascending/descending, multi-column sort <!-- req:sheet-0502 -->
- [ ] Split column by delimiter / number of characters / positions / case / digit transitions <!-- req:sheet-0503 -->
- [ ] Merge columns, extract text (length, first/last chars, range, text before/after delimiter) <!-- req:sheet-0504 -->
- [ ] Format text: lowercase, uppercase, capitalize each word, trim, clean, add prefix/suffix <!-- req:sheet-0505 -->
- [ ] Replace values / replace errors <!-- req:sheet-0506 -->
- [ ] Fill down / fill up <!-- req:sheet-0507 -->
- [ ] Pivot column, unpivot columns / unpivot other / unpivot selected <!-- req:sheet-0508 -->
- [ ] Transpose, reverse rows, count rows <!-- req:sheet-0509 -->
- [ ] Group By (basic/advanced, aggregations, all rows) <!-- req:sheet-0510 -->
- [ ] Merge queries (join kinds: left/right/full outer, inner, left/right anti, fuzzy matching options) <!-- req:sheet-0511 -->
- [ ] Append queries (two / three or more) <!-- req:sheet-0512 -->
- [ ] Data type detection/change (text, decimal, whole number, date, time, datetime, duration, logical, binary, percentage, currency, any) <!-- req:sheet-0513 -->
- [ ] Locale-aware type conversion <!-- req:sheet-0514 -->
- [ ] Add column: custom column (M formula), conditional column, index column, duplicate column, examples column (column from examples) <!-- req:sheet-0515 -->
- [ ] Date/time transforms (date only, year, month, day, week, quarter, day of week/year, start/end of month/quarter/year, age, subtract dates, combine date+time) <!-- req:sheet-0516 -->
- [ ] Number transforms (round, absolute, power, sqrt, log, sign, modulo, integer divide, percentage of, scientific) <!-- req:sheet-0517 -->
- [ ] Statistics column ops (sum, min, max, median, average, standard deviation, count values/distinct) <!-- req:sheet-0518 -->
- [ ] Text transforms (length, extract, parse XML/JSON) <!-- req:sheet-0519 -->
- [ ] Structured column expand (list, record, table columns) <!-- req:sheet-0520 -->
- [ ] Parameters (create/manage, parameter queries, type/allowed values) <!-- req:sheet-0521 -->
- [ ] Custom functions (create from query, invoke custom function) <!-- req:sheet-0522 -->
- [ ] Query dependencies view <!-- req:sheet-0523 -->
- [ ] Data profiling: column quality, column distribution, column profile (value distribution, statistics) — Remaining: profiling pane remains. Implemented part: implemented subset: pure engine (valid/error/empty quality counts+shares, ranked value distribution with cap+other total, distinct/unique, type counts, numeric sum/min/max/average/median/sample-deviation and text-length statistics, table profiling over ragged rows, unit-tested <!-- req:sheet-0524 -->
- [ ] Query settings: name, description, load destinations (table, pivot, chart, connection only, data model) <!-- req:sheet-0525 -->
- [ ] Close & Load / Close & Load To <!-- req:sheet-0526 -->
- [ ] Refresh query / refresh all, background refresh, refresh on open, refresh every N minutes <!-- req:sheet-0527 -->
- [ ] Query properties: enable fast data load, privacy levels, formula firewall handling <!-- req:sheet-0528 -->
- [ ] Data source settings: credentials, permission levels, clear permissions <!-- req:sheet-0529 -->
- [ ] Combine files from folder (sample file transform) <!-- req:sheet-0530 -->
- [ ] Web connector: from web page tables, web API (JSON), headers <!-- req:sheet-0531 -->
- [ ] PDF connector: tables/pages extraction <!-- req:sheet-0532 -->
- [ ] Error handling: keep errors, remove errors, replace errors, error rows inspection <!-- req:sheet-0533 -->
- [ ] Query folding indicators / native query view where supported <!-- req:sheet-0534 -->
- [ ] Incremental refresh / query diagnostics concept (where Excel exposes) <!-- req:sheet-0535 -->
- [ ] Duplicate/reference query, move query to group, query groups <!-- req:sheet-0536 -->

### Queries & Connections <!-- req:sheet-0537 -->

- [ ] Queries & Connections pane (queries tab, connections tab) <!-- req:sheet-0538 -->
- [ ] Workbook connections list, connection properties dialog <!-- req:sheet-0539 -->
- [ ] Refresh All (Ctrl+Alt+F5), refresh single connection <!-- req:sheet-0540 -->
- [ ] Connection properties: name, description, refresh control, usage (where used), definition (connection string, command text/type) <!-- req:sheet-0541 -->
- [ ] External data range properties (refresh, layout preservation, fill formulas down) <!-- req:sheet-0542 -->
- [ ] Edit Links dialog (source, type, update, open source, change source, break link, startup prompt) <!-- req:sheet-0543 -->
- [ ] Existing connections browser (connection files .odc, tables in workbook) <!-- req:sheet-0544 -->
- [ ] Data model connections (Power Pivot) — see Pivot section <!-- req:sheet-0545 -->
- [ ] OLAP connections, cube functions refresh <!-- req:sheet-0546 -->
- [ ] Text/CSV import wizard (delimited/fixed width, column types, text qualifier) <!-- req:sheet-0547 -->
- [ ] XML import/export maps (XML Source pane, map elements to cells, import/export XML data, map properties) <!-- req:sheet-0548 -->

### Sort & Filter <!-- req:sheet-0549 -->

- [x] Sort A→Z, Z→A (text, numbers, dates, colors) (sheet.sort, Excel ordering numbers<text<logical<error, blanks last both directions) <!-- req:sheet-0550 -->
- [x] Custom Sort dialog: multiple levels, sort by values/cell color/font color/cell icon, order lists (weekdays, months, custom) (levels + colour + weekday/month/user lists via procedure, panel single-level) <!-- req:sheet-0551 -->
- [ ] Custom Sort dialog: multiple levels, sort by values/cell color/font color/cell icon, order lists (weekdays, months, custom) (levels + colour + weekday/month/user lists via procedure, panel single-level; cell icon open): remaining part — Remaining: cell icon open <!-- req:sheet-1003 -->
- [x] Sort options: case sensitive, orientation top-to-bottom/left-to-right, has headers <!-- req:sheet-0552 -->
- [ ] Custom lists management (create from cells, type entries, delete) (workbook.customLists model + sort use; management UI open) <!-- req:sheet-0553 -->
- [x] AutoFilter toggle (Ctrl+Shift+L) (sheet.autoFilter over a range) <!-- req:sheet-0554 -->
- [ ] AutoFilter toggle (Ctrl+Shift+L) (sheet.autoFilter over a range; keybinding open): remaining part — Remaining: keybinding open <!-- req:sheet-1004 -->
- [ ] Filter dropdown: sort options, clear filter, filter by color/icon, text/number/date filters (equals, contains, begins with, between, top 10, above/below average, blanks) (criteria engine covers values/text/number/top10/average/blanks/cell-colour via sheet.applyFilter; dropdown UI partial — sidebar contains filter) <!-- req:sheet-0555 -->
- [ ] Search box in filter dropdown, select all / checkbox value list (incl. grouped dates) <!-- req:sheet-0556 -->
- [ ] Filter by selection / cell value (right-click) <!-- req:sheet-0557 -->
- [x] Advanced Filter (list range, criteria range, copy to location, unique records only) (sheet.advancedFilter, OR rows/AND columns, operators, wildcards) <!-- req:sheet-0558 -->
- [x] Clear filter (all / per column), Reapply filter (sheet.clearFilter + reapply on criteria change) <!-- req:sheet-0559 -->
- [x] Filter state persistence in file, hidden rows from filtering (autoFilter on worksheet model, rowData.hd) <!-- req:sheet-0560 -->
- [ ] Filter state persistence in file, hidden rows from filtering (autoFilter on worksheet model, rowData.hd; xlsx autoFilter round-trip open): remaining part — Remaining: xlsx autoFilter round-trip open <!-- req:sheet-1005 -->
- [x] SUBTOTAL/AGGREGATE ignore filtered rows correctly (calc ignores filter-hidden rows for SUBTOTAL, 10x codes also manually hidden, nested SUBTOTAL/AGGREGATE cells ignored, AGGREGATE options table) <!-- req:sheet-0561 -->
- [ ] Sort warning: expand selection vs continue with current selection; sort with merged cells handling <!-- req:sheet-0562 -->

### Data Tools <!-- req:sheet-0563 -->

- [x] Text to Columns wizard (delimited/fixed width, delimiters incl. other, text qualifier, column data formats, destination) (sheet.textToColumns; panel delimiter entry) <!-- req:sheet-0564 -->
- [x] Flash Fill (also Home) from Data tab (sheet.flashFill infers extract-between-delimiters/word/case/prefix/suffix from examples, unmatched rows reported not guessed; sidebar section) <!-- req:sheet-0565 -->
- [x] Remove Duplicates dialog (column selection, headers) (sheet.removeDuplicates; panel all-columns) <!-- req:sheet-0566 -->
- [ ] Data Validation entry (see dedicated section) <!-- req:sheet-0567 -->
- [x] Consolidate dialog (function, references, top/left labels, create links) (sheet.consolidate sum/average/count/max/min/product/stdDev/var, label or position keys, create-links writes SUM-style formulas) <!-- req:sheet-0568 -->
- [x] What-If Analysis: Scenario Manager (add/edit/delete/show/merge scenarios, summary/pivot report, changing cells) (workbook.scenarios persisted, upsert/delete/show/merge with rename-on-collision, summary report sheet) <!-- req:sheet-0569 -->
- [ ] What-If Analysis: Scenario Manager (add/edit/delete/show/merge scenarios, summary/pivot report, changing cells) (workbook.scenarios persisted, upsert/delete/show/merge with rename-on-collision, summary report sheet; pivot report open): remaining part — Remaining: pivot report open <!-- req:sheet-1006 -->
- [x] What-If: Goal Seek (set cell, to value, by changing cell) (sheet.goalSeek secant solver, found/not-found reported honestly, dependents recalculated) <!-- req:sheet-0570 -->
- [x] What-If: Data Table (row/column input cells, one/two variable) (sheet.dataTable one-var row/column + two-var grid, Excel layout with =TABLE formulas) <!-- req:sheet-0571 -->
- [x] Forecast Sheet (see Forecast) <!-- req:sheet-0572 -->
- [ ] Relationships (data model table relationships manage dialog) — Remaining: manage dialog remains. Implemented part: implemented subset: data-model engine (many-to-one relationships, active/inactive, cross-filter direction, one active relationship per pair, active-cycle refusal, directed filter-propagation paths, unit-tested <!-- req:sheet-0573 -->
- [ ] Manage Data Model (Power Pivot window: diagram view, data view, measures, KPIs, hierarchies, perspectives, calculated columns, DAX formula bar) — Remaining: Power Pivot window remains. Implemented part: implemented subset: model + validation engine (defensive normalise, named validation errors, unit-tested <!-- req:sheet-0574 -->
- [ ] DAX measure creation/editing, check formula — Remaining: editing UI remains. Implemented part: implemented subset: measure model with DAX reference-integrity check in (unknown table/column, empty/unbalanced expression, name collisions, unit-tested); DAX evaluation (`evaluateDax`: aggregations, DIVIDE/IF, CALCULATE + ALL, measure refs, filter propagation, named refusals), unit-tested <!-- req:sheet-0575 -->
- [ ] Calculated columns in data model — Remaining: aggregations/CALCULATE/measure refs in a calculated column refuse by name), editing UI remains. Implemented part: implemented subset: calculated-column model with the same DAX reference check in, unit-tested; materialisation landed (`materializeCalculatedColumns`: row-context DAX with RELATED, dependency order, cycle refusal, measures/filters read calculated columns <!-- req:sheet-0576 -->
- [ ] Manage measures dialog — Remaining: dialog remains. Implemented part: implemented subset: measures registry model in, unit-tested <!-- req:sheet-0577 -->
- [ ] CUBE functions against data model/OLAP (see Formulas) — Remaining: execution against the data model landed (`evaluateCubeCall` in, unit-tested), external OLAP/MDX remains. Implemented part: call parsing landed (`parseCubeCall` <!-- req:sheet-0578 -->

### Forecast <!-- req:sheet-0579 -->

- [x] Create Forecast Sheet dialog (options: start/end, confidence interval, seasonality detect/manual, timeline/value ranges, fill missing points, aggregate duplicates, chart type line/column) (sidebar section, server preview with SVG chart, seasonality detect/none/manual 4/7/12, interpolation/zeros completion, average/sum/median/max/min/count aggregation) <!-- req:sheet-0580 -->
- [x] FORECAST.ETS, FORECAST.ETS.CONFINT, FORECAST.ETS.SEASONALITY, FORECAST.ETS.STAT functions (additive Holt-Winters, SSE-fitted alpha/beta/gamma, Excel argument order + aggregation/completion codes, STAT types 1-8, fit cache so per-row formulas don't refit) <!-- req:sheet-0581 -->
- [x] Forecast table + chart generation on new sheet (Timeline/Actual/Forecast/Lower/Upper table with live FORECAST.ETS formulas referencing source ranges, chart object persisted in worksheet charts model + sidebar line/column preview; grid-embedded chart rendering is Charts-section work) <!-- req:sheet-0582 -->

### Outline <!-- req:sheet-0583 -->

- [ ] Group rows/columns (outline levels, +/- buttons, level buttons 1-8) (levels 1-7 rows+columns, sidebar group list with collapse/expand + level buttons; grid-gutter +/- rendering open — Univer surface) <!-- req:sheet-0584 -->
- [x] Ungroup (sheet.ungroupRange lowers levels, stale collapse state pruned) <!-- req:sheet-0585 -->
- [x] Auto Outline (from formulas/summary rows) (sheet.autoOutline groups blocks aggregated by SUM/AVERAGE/SUBTOTAL/… summary formulas, nested summaries nest) <!-- req:sheet-0586 -->
- [x] Subtotal dialog (at each change in, use function, add subtotal to, replace, page break between groups, summary below data) (sheet.applySubtotals, SUBTOTAL(10x) rows + grand total, detail level 2 / subtotal level 1 outline, replace, row page breaks, summary below/above) <!-- req:sheet-0587 -->
- [x] Remove subtotals (sheet.removeSubtotals recognises SUBTOTAL+Total rows incl. xlsx round-tripped, removes outline/breaks) <!-- req:sheet-0588 -->
- [x] Show/hide detail, outline symbols toggle (collapse/expand per group + show-to-level, showSymbols setting stored/reported) <!-- req:sheet-0589 -->
- [ ] Show/hide detail, outline symbols toggle (collapse/expand per group + show-to-level, showSymbols setting stored/reported; gutter symbol rendering open): remaining part — Remaining: gutter symbol rendering open <!-- req:sheet-1007 -->
- [x] Outline settings (summary rows below/right) (summaryBelow/summaryRight/showSymbols settings, xlsx outlineProperties + outlineLevel + rowBreaks round-trip) <!-- req:sheet-0590 -->

## Review <!-- req:sheet-0591 -->

- [ ] Proofing: Spelling check (F7) dialog, suggestions, ignore/add to dictionary, options (ignore uppercase, numbers, URLs) <!-- req:sheet-0592 -->
- [ ] Thesaurus pane <!-- req:sheet-0593 -->
- [x] Workbook Statistics (sheets, cells with data, tables, pivots, formulas, etc.) (sheet.workbookStatistics — sheets/hidden, cells, formulas, numbers/text/booleans/errors, words, merged, tables, charts, hyperlinks, validations, conditional formats, defined names, comments/notes; sidebar grid) <!-- req:sheet-0594 -->
- [x] Check Accessibility pane (errors/warnings/tips, fix actions, alt text, reading order) (sheet.reviewAccessibility — existing checker + chart-missing-alt-text + reading order, sidebar findings by severity, setChartAltText fix) <!-- req:sheet-0595 -->
- [ ] Check Accessibility pane (errors/warnings/tips, fix actions, alt text, reading order): remaining part — Remaining: grid fix actions open <!-- req:sheet-1008 -->
- [ ] Smart Lookup / Insights pane (definitions, web search) concept <!-- req:sheet-0596 -->
- [ ] Translate pane (selection/sheet translation, languages) <!-- req:sheet-0597 -->
- [ ] Language settings (proofing languages, display language) <!-- req:sheet-0598 -->
- [ ] New Comment (threaded comments): add, reply, resolve/reopen, edit, delete, @mention (threaded comments model + add/reply/edit/delete/resolve/reopen, @mentions parsed, sidebar pane; grid popups open — Univer surface) <!-- req:sheet-0599 -->
- [x] Notes (legacy comments): add/edit/delete, show/hide, author display, formatting (notes model + add/edit/delete, show/hide, author, size) <!-- req:sheet-0600 -->
- [ ] Notes (legacy comments): add/edit/delete, show/hide, author display, formatting (notes model + add/edit/delete, show/hide, author, size; sidebar pane, grid rendering open): remaining part — Remaining: sidebar pane, grid rendering open <!-- req:sheet-1009 -->
- [x] Show Comments pane (all threads, navigate) (sidebar comments pane listing all threads with sheet!ref, resolved state) <!-- req:sheet-0601 -->
- [x] Previous/Next comment navigation (sheet.commentNavigation wraps in sheet/row-major order, sidebar Previous/Next highlights current) <!-- req:sheet-0602 -->
- [ ] Previous/Next comment navigation (sheet.commentNavigation wraps in sheet/row-major order, sidebar Previous/Next highlights current; grid jump open): remaining part — Remaining: grid jump open <!-- req:sheet-1010 -->
- [x] Show/hide comments/notes on sheet, comment indicators (review settings showComments/showNotes/showIndicators persisted + sidebar toggles) <!-- req:sheet-0603 -->
- [ ] Show/hide comments/notes on sheet, comment indicators (review settings showComments/showNotes/showIndicators persisted + sidebar toggles; grid indicator rendering open): remaining part — Remaining: grid indicator rendering open <!-- req:sheet-1011 -->
- [x] Convert notes to threaded comments (sheet.convertNotesToComments one or all) <!-- req:sheet-0604 -->
- [ ] Ink annotations review (see Draw) <!-- req:sheet-0605 -->
- [ ] Protect Sheet / Protect Workbook entry points (see Protection) <!-- req:sheet-0606 -->
- [ ] Allow Edit Ranges (see Protection) <!-- req:sheet-0607 -->
- [ ] Unshare Workbook / track changes legacy (highlight changes, accept/reject changes) where applicable <!-- req:sheet-0608 -->
- [ ] Compare files / spreadsheet compare concept (Inquire: workbook analysis, cell relationships, compare workbooks, clean excess formatting) <!-- req:sheet-0609 -->
- [ ] Restrict editing / IRM permissions pane <!-- req:sheet-0610 -->
- [ ] Hide ink, comment print settings <!-- req:sheet-0611 -->
- [ ] Comments in co-authoring with presence (see Collaboration) <!-- req:sheet-0612 -->

## View <!-- req:sheet-0613 -->

### Workbook Views <!-- req:sheet-0614 -->

- [x] Normal view (view.mode normal/pageBreakPreview/pageLayout persisted, sidebar mode buttons, xlsx sheetView round-trip) <!-- req:sheet-0615 -->
- [x] Page Break Preview (drag breaks, page numbers, print area shading) (sheet.pageBreakPreview pages from print area/used range + manual breaks + page order, sidebar page list) <!-- req:sheet-0616 -->
- [ ] Page Break Preview (drag breaks, page numbers, print area shading) (sheet.pageBreakPreview pages from print area/used range + manual breaks + page order, sidebar page list; grid drag/shading open): remaining part — Remaining: grid drag/shading open <!-- req:sheet-1012 -->
- [x] Page Layout view (headers/footers editing in place, rulers) (pageLayout mode + ruler toggle) <!-- req:sheet-0617 -->
- [ ] Page Layout view (headers/footers editing in place, rulers) (pageLayout mode + ruler toggle; header/footer model from in-place grid editing open): remaining part — Remaining: header/footer model from in-place grid editing open <!-- req:sheet-1013 -->
- [x] Custom Views (add/show/delete, print settings + hidden rows/cols/filters inclusion) (add/show/delete with optional print-settings and hidden rows/cols + AutoFilter capture/restore) <!-- req:sheet-0618 -->
- [x] Full Screen mode (persisted toggle + browser fullscreen API from sidebar) <!-- req:sheet-0619 -->
- [x] Focus Cell (highlight row/column of active cell, color choice) (focusCell toggle + colour persisted) <!-- req:sheet-0620 -->
- [ ] Focus Cell (highlight row/column of active cell, color choice) (focusCell toggle + colour persisted; grid crosshair rendering open): remaining part — Remaining: grid crosshair rendering open <!-- req:sheet-1014 -->
- [x] Sheet View (per-user sort/filter view, create/rename/exit/keep, temporary views in co-authoring) (create/rename/apply/exit/keep/delete, temporary drops on exit, AutoFilter snapshot per view) <!-- req:sheet-0621 -->

### Show <!-- req:sheet-0622 -->

- [x] Ruler toggle (Page Layout) (showRuler persisted + sidebar toggle) <!-- req:sheet-0623 -->
- [x] Gridlines toggle (synced into pageSetup.showGridLines, xlsx round-trip) <!-- req:sheet-0624 -->
- [x] Formula Bar toggle (showFormulaBar persisted + sidebar toggle) <!-- req:sheet-0625 -->
- [x] Headings toggle (row/column headers) (synced into pageSetup.showHeadings, xlsx round-trip) <!-- req:sheet-0626 -->
- [x] Navigation pane / selection pane (navigationPane sheets/tables/charts/defined names, sidebar list) <!-- req:sheet-0627 -->

### Zoom <!-- req:sheet-0628 -->

- [x] Zoom slider + percentage, zoom dialog (preset/custom/selection) (per-sheet zoom 10–400, slider + presets 50/75/100/150/200 + custom percent, xlsx zoomScale) <!-- req:sheet-0629 -->
- [x] 100% button, Zoom to Selection (100% button + zoomToSelection fits range px size into viewport) <!-- req:sheet-0630 -->
- [x] Ctrl+mouse-wheel zoom (Ctrl+wheel over grid, throttled, server setZoom) <!-- req:sheet-0631 -->

### Window <!-- req:sheet-0632 -->

- [x] New Window (same workbook second window) (windows model, newWindow with own sheet/mode/zoom) <!-- req:sheet-0633 -->
- [x] Arrange All (tiled, horizontal, vertical, cascade; active workbook windows only) (arrangeWindows percent rects for visible windows) <!-- req:sheet-0634 -->
- [x] Freeze Panes (freeze top row, first column, custom at selection) (freezePanes topRow/firstColumn/custom, xlsx freeze round-trip) <!-- req:sheet-0635 -->
- [x] Unfreeze panes (freezePanes kind none) <!-- req:sheet-0636 -->
- [x] Split window (horizontal/vertical/both, draggable splitters) (per-sheet split panes model + sidebar) <!-- req:sheet-0637 -->
- [ ] Split window (horizontal/vertical/both, draggable splitters) (per-sheet split panes model + sidebar; draggable grid splitters open): remaining part — Remaining: draggable grid splitters open <!-- req:sheet-1015 -->
- [x] Remove split (removeSplit) <!-- req:sheet-0638 -->
- [x] Hide/Unhide workbook window (setWindowHidden, last visible window protected) <!-- req:sheet-0639 -->
- [x] View Side by Side, synchronous scrolling, reset window position (setSideBySide + synchronousScrolling + resetWindowPosition) <!-- req:sheet-0640 -->
- [x] Switch Windows menu (sidebar window list + switchWindow restores sheet/mode/zoom) <!-- req:sheet-0641 -->
- [x] Save workspace concept (legacy) (exportWorkspace/importWorkspace snapshot of view/custom/sheet views/windows) <!-- req:sheet-0642 -->
- [ ] Macros view entry (see Automate) <!-- req:sheet-0643 -->

### Sheet / Grid Display <!-- req:sheet-0644 -->

- [ ] Row heights/column widths rendering, hidden row/col indicators <!-- req:sheet-0645 -->
- [ ] Sheet tab bar (scroll, active tab, tab colors, add sheet button) <!-- req:sheet-0646 -->
- [ ] Status bar: ready/edit mode, average/count/sum of selection, caps/num/scroll lock, macro recording, accessibility checker, sheet view, zoom controls, customize status bar menu <!-- req:sheet-0647 -->
- [ ] Scroll bars, scroll lock behaviour, end mode <!-- req:sheet-0648 -->
- [ ] Cell selection rendering (active cell, range, fill handle, copy marquee) <!-- req:sheet-0649 -->
- [ ] Formula bar + Name Box rendering (see Home Editing) <!-- req:sheet-0650 -->
- [ ] Ribbon: tabs, groups, dialog launchers, collapse/expand, auto-hide, customize ribbon, quick access toolbar customize <!-- req:sheet-0651 -->
- [ ] Contextual tabs appear for tables/charts/pivots/shapes/etc. <!-- req:sheet-0652 -->
- [ ] Backstage view (see File) <!-- req:sheet-0653 -->
- [ ] Dark mode / office theme (colorful, dark gray, black, white) UI themes <!-- req:sheet-0654 -->
- [ ] Touch mode spacing toggle <!-- req:sheet-0655 -->
- [ ] High-contrast / forced-colors support (see Accessibility) <!-- req:sheet-0656 -->
- [ ] Multiple monitor / window resize behaviour <!-- req:sheet-0657 -->

## Automate / Macros / VBA <!-- req:sheet-0658 -->

- [ ] Record Macro (name, shortcut key, store in workbook/personal/new, description) <!-- req:sheet-0659 -->
- [ ] Stop recording, relative references toggle <!-- req:sheet-0660 -->
- [ ] Run macro dialog (list, run, step into, edit, delete, options) <!-- req:sheet-0661 -->
- [ ] Macro security settings (disable all, disable with notification, digitally signed only, enable all) <!-- req:sheet-0662 -->
- [ ] Trusted locations / trusted documents for macros <!-- req:sheet-0663 -->
- [ ] VBA editor equivalent: project explorer, code windows, properties, immediate window, locals/watch, breakpoints, step execution — status: explicitly decided (implemented, subset, or documented non-goal) <!-- req:sheet-0664 -->
- [ ] VBA language support status: syntax, objects (Workbook/Worksheet/Range), events — explicitly decided <!-- req:sheet-0665 -->
- [ ] Office Scripts (TypeScript) record/edit/run, script gallery <!-- req:sheet-0666 -->
- [ ] Power Automate flows integration entry point <!-- req:sheet-0667 -->
- [ ] Custom functions via add-ins / script functions status <!-- req:sheet-0668 -->
- [ ] Add-ins: Excel add-ins dialog, COM add-ins, web add-ins (task pane/content), store <!-- req:sheet-0669 -->
- [ ] Developer tab: Visual Basic, Macros, Record, Use Relative References, Add-ins, Controls (form controls, ActiveX), Source (XML maps), Document Panel <!-- req:sheet-0670 -->
- [ ] Form controls: button, combo box, check box, spin button, list box, option button, group box, label, scroll bar (link cell, format control) <!-- req:sheet-0671 -->
- [ ] ActiveX controls status (explicitly decided) <!-- req:sheet-0672 -->
- [ ] Assign macro to shape/button/control <!-- req:sheet-0673 -->
- [ ] Workbook/sheet events (open, activate, change, selection change) status <!-- req:sheet-0674 -->
- [ ] UserForms status (explicitly decided) <!-- req:sheet-0675 -->
- [ ] .xlsm macro preservation on round-trip even if not executed <!-- req:sheet-0676 -->
- [ ] Macro virus / content blocked banner behaviour <!-- req:sheet-0677 -->

## PivotTables & PivotCharts <!-- req:sheet-0678 -->

- [ ] Insert PivotTable dialog (source table/range/external/data model, destination new/existing sheet) <!-- req:sheet-0679 -->
- [ ] Recommended PivotTables <!-- req:sheet-0680 -->
- [ ] PivotTable Fields pane (search, field list, drag to Filters/Columns/Rows/Values, defer layout update) <!-- req:sheet-0681 -->
- [ ] Field settings: custom name, subtotals (auto/none/custom functions), layout (show in outline/compact/tabular, repeat item labels, blank line after item), filters, sort <!-- req:sheet-0682 -->
- [ ] Value field settings: summarize by (sum, count, average, max, min, product, count numbers, stddev, var, etc.), number format <!-- req:sheet-0683 -->
- [ ] Show values as (no calc, % of grand total/column/row/parent, difference from, % difference, running total, % running total, rank smallest/largest, index) <!-- req:sheet-0684 -->
- [ ] Calculated fields (formula, insert/delete), calculated items <!-- req:sheet-0685 -->
- [ ] Solve order, list formulas (calculated fields/items) <!-- req:sheet-0686 -->
- [ ] Grouping: dates (seconds..years), numbers (start/end/by), manual selection grouping, ungroup <!-- req:sheet-0687 -->
- [ ] Expand/collapse field items, expand/collapse entire field, drill down (double-click detail sheet) <!-- req:sheet-0688 -->
- [ ] Sort pivot (A-Z, Z-A, more sort options, manual drag order, sort by value) <!-- req:sheet-0689 -->
- [ ] Filter pivot: label filters, value filters, top 10, manual item checkboxes, search <!-- req:sheet-0690 -->
- [ ] Report filter pages (show report filter pages) <!-- req:sheet-0691 -->
- [ ] Grand totals on/off for rows/columns, subtotals position (top/bottom/do not show) <!-- req:sheet-0692 -->
- [ ] Layout: compact/outline/tabular form, blank rows, repeat all item labels <!-- req:sheet-0693 -->
- [ ] PivotTable Options dialog (layout & format, totals & filters, display, printing, data: save source data, refresh on open, number of items to retain) <!-- req:sheet-0694 -->
- [ ] Refresh pivot, refresh all, change data source, clear all, select (entire table/labels/values) <!-- req:sheet-0695 -->
- [ ] Move pivot table, clear pivot <!-- req:sheet-0696 -->
- [ ] Pivot styles gallery + custom pivot styles, banded rows/columns, row/column headers toggles <!-- req:sheet-0697 -->
- [ ] Conditional formatting on pivot values (scoped to cells/field) <!-- req:sheet-0698 -->
- [ ] Slicers/timelines connected to pivot (see Insert) <!-- req:sheet-0699 -->
- [ ] GETPIVOTDATA generation when referencing pivot cell (toggle) <!-- req:sheet-0700 -->
- [ ] OLAP pivot: cube fields, MDX, member properties, named sets, KPI display <!-- req:sheet-0701 -->
- [ ] Data Model pivot: relationships, measures (DAX), hierarchies, distinct count aggregation <!-- req:sheet-0702 -->
- [ ] Implicit measures, explicit measures in field list <!-- req:sheet-0703 -->
- [ ] PivotChart insertion (from pivot or data) <!-- req:sheet-0704 -->
- [ ] PivotChart field buttons (show/hide, filter from chart), field list linkage <!-- req:sheet-0705 -->
- [ ] PivotChart types/styles/layouts matching chart section <!-- req:sheet-0706 -->
- [ ] Classic pivot layout / drag fields in grid option <!-- req:sheet-0707 -->
- [ ] Show items with no data, show empty rows/columns handling, #DIV/0! etc. error display option, empty cell display text <!-- req:sheet-0708 -->
- [ ] Preserve cell formatting on update toggle, autofit column widths on update toggle <!-- req:sheet-0709 -->
- [ ] Pivot cache sharing, cache refresh semantics, source data saved in file <!-- req:sheet-0710 -->
- [ ] Very large pivot performance (server-side aggregation) <!-- req:sheet-0711 -->

## Conditional Formatting <!-- req:sheet-0712 -->

- [x] Highlight Cells Rules: greater/less/between/equal, text contains, date occurring, duplicate/unique values (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0713 -->
- [x] Top/Bottom Rules: top/bottom 10 items, top/bottom 10%, above/below average (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0714 -->
- [ ] Data Bars (gradient/solid, min/max types: number/percent/formula/percentile/automatic, negative bar color/axis position, border) <!-- req:sheet-0715 -->
- [ ] Color Scales (2-color, 3-color, min/mid/max types and values) <!-- req:sheet-0716 -->
- [ ] Icon Sets (directional, shapes, indicators, ratings; icon thresholds value/percent/percentile/formula, reverse order, show icon only) <!-- req:sheet-0717 -->
- [ ] Custom icon sets (per-threshold icon choice) <!-- req:sheet-0718 -->
- [x] New Rule dialog: format all cells by value, only cells that contain, top/bottom ranked, above/below average, unique/duplicate, formula-based (sidebar New Rule form) <!-- req:sheet-0719 -->
- [x] Formula-based rules with relative/absolute references (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0720 -->
- [ ] Rule formats: number format, font, border, fill <!-- req:sheet-0721 -->
- [x] Manage Rules dialog (scope this worksheet/other sheets/table/pivot, edit/delete, priority order, stop if true) (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0722 -->
- [ ] Clear rules (from selection, entire sheet, table, pivot) (entire sheet done) <!-- req:sheet-0723 -->
- [ ] Rules applied to tables/pivots with correct scoping <!-- req:sheet-0724 -->
- [ ] Conditional format evaluation order and precedence vs manual formatting <!-- req:sheet-0725 -->
- [ ] CF with text, dates, errors, blanks handling matching Excel <!-- req:sheet-0726 -->
- [ ] CF survives sort/filter/insert/delete rows-columns with range adjustment <!-- req:sheet-0727 -->
- [ ] CF in print/PDF output identical to screen <!-- req:sheet-0728 -->

## Data Validation <!-- req:sheet-0729 -->

- [x] Validation criteria: any value, whole number, decimal, list, date, time, text length, custom formula (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0730 -->
- [x] Operators: between/not between, equal/not equal, greater/less (or equal) (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0731 -->
- [x] List source: typed list, range, table column, named range; in-cell dropdown toggle (typed/range/named via formula field) <!-- req:sheet-0732 -->
- [x] Ignore blank option (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0733 -->
- [x] Input message (title, message, show when cell selected) (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0734 -->
- [x] Error alert styles: stop, warning, information (title, message, icons) (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0735 -->
- [ ] Circle invalid data / clear validation circles (server readout list; grid circles pending) <!-- req:sheet-0736 -->
- [ ] Copy validation via paste special <!-- req:sheet-0737 -->
- [x] Validation applied to ranges, whole rows/columns (model + server evaluation + xlsx; panel UI) <!-- req:sheet-0738 -->
- [ ] Dropdown search/autocomplete behaviour <!-- req:sheet-0739 -->
- [ ] Validation with dynamic array spill list source <!-- req:sheet-0740 -->
- [ ] Invalid existing data handling on rule change <!-- req:sheet-0741 -->

## Protection <!-- req:sheet-0742 -->

- [ ] Protect Sheet dialog: password, allow list (select locked/unlocked, format cells/columns/rows, insert/delete columns/rows/hyperlinks, sort, autofilter, pivot reports, objects, scenarios) <!-- req:sheet-0743 -->
- [ ] Unprotect sheet (password prompt) <!-- req:sheet-0744 -->
- [ ] Locked cell attribute, hidden formula attribute (Format Cells Protection tab) <!-- req:sheet-0745 -->
- [ ] Allow Edit Ranges (ranges, passwords, permissions, title) <!-- req:sheet-0746 -->
- [ ] Protect Workbook: structure (sheet add/delete/move/rename/hide), windows; password <!-- req:sheet-0747 -->
- [ ] Encrypt with password (document open password), remove password <!-- req:sheet-0748 -->
- [ ] Mark as Final <!-- req:sheet-0749 -->
- [ ] Restrict access / IRM (read/change permissions, expiration) <!-- req:sheet-0750 -->
- [ ] Digital signatures (add, view, remove; signature line) <!-- req:sheet-0751 -->
- [ ] Protected View for untrusted files (banner, enable editing) <!-- req:sheet-0752 -->
- [ ] Trusted documents / locations behaviour <!-- req:sheet-0753 -->
- [ ] Password strength / hashing matching OOXML specs for round-trip <!-- req:sheet-0754 -->
- [ ] Protection enforced server-side (client cannot bypass via API) <!-- req:sheet-0755 -->

## Collaboration / Co-authoring / Comments <!-- req:sheet-0756 -->

- [ ] Real-time co-authoring: multiple editors, live cell edits via websocket diffs <!-- req:sheet-0757 -->
- [ ] Presence: avatars, colored selection carets per collaborator, name flags <!-- req:sheet-0758 -->
- [ ] Follow collaborator view mode <!-- req:sheet-0759 -->
- [ ] Conflict resolution when editing same cell (last writer wins + notice, no data loss) <!-- req:sheet-0760 -->
- [ ] Threaded comments with @mentions, replies, resolve (see Review) <!-- req:sheet-0761 -->
- [ ] Comments pane, comment notifications <!-- req:sheet-0762 -->
- [ ] Share dialog: invite by email/link, view vs edit, expiration, password on link <!-- req:sheet-0763 -->
- [ ] Version history: autosave versions, view/restore/compare versions, named versions <!-- req:sheet-0764 -->
- [ ] Change tracking / show changes pane (who changed what cell, old/new value, filter by sheet/range/person/time) <!-- req:sheet-0765 -->
- [ ] Sheet views per user (own sort/filter without affecting others) <!-- req:sheet-0766 -->
- [ ] Co-authoring with tables, pivots, charts, conditional formatting, data validation, Power Query refresh conflicts handled <!-- req:sheet-0767 -->
- [ ] Offline editing queue + sync on reconnect <!-- req:sheet-0768 -->
- [ ] Guest/anonymous link editing rules <!-- req:sheet-0769 -->
- [ ] Permission enforcement server-side (viewer cannot edit via API) <!-- req:sheet-0770 -->
- [ ] Activity feed / file activity <!-- req:sheet-0771 -->
- [ ] Real-time typing indicators in formula bar / cell being edited lock soft-warning <!-- req:sheet-0772 -->

## Accessibility <!-- req:sheet-0773 -->

- [ ] Full keyboard operability of grid, ribbon (Alt keytips), dialogs, panes <!-- req:sheet-0774 -->
- [ ] Screen reader support: cell address/value/formula announcement, sheet tabs, selection changes, table headers, chart descriptions <!-- req:sheet-0775 -->
- [ ] Accessibility Checker rules (alt text, table header, merged cells, sheet name, contrast, etc.) <!-- req:sheet-0776 -->
- [ ] Alt text on images, charts, shapes, tables, pivots, sparklines <!-- req:sheet-0777 -->
- [ ] Reading order for objects <!-- req:sheet-0778 -->
- [ ] Color contrast meeting WCAG for UI and default content; not color-only meaning warnings <!-- req:sheet-0779 -->
- [ ] High contrast / forced colors mode support <!-- req:sheet-0780 -->
- [ ] Zoom to 400% without loss, text scaling <!-- req:sheet-0781 -->
- [ ] Focus visible indicators everywhere <!-- req:sheet-0782 -->
- [ ] Reduced motion respect <!-- req:sheet-0783 -->
- [ ] Voice control / dictation entry into cells <!-- req:sheet-0784 -->
- [ ] Accessible PDF export (tags, reading order, alt text) <!-- req:sheet-0785 -->
- [ ] Keyboard shortcut discoverability (tooltips show shortcuts) <!-- req:sheet-0786 -->

## Printing / Page Setup <!-- req:sheet-0787 -->

- [ ] Print preview (accurate pagination, zoom, page navigation) <!-- req:sheet-0788 -->
- [ ] Printer selection, copies, collation <!-- req:sheet-0789 -->
- [ ] Print what: active sheets, entire workbook, selection, selected chart/table <!-- req:sheet-0790 -->
- [ ] Page range (all, custom from-to) <!-- req:sheet-0791 -->
- [ ] Single/double-sided, stapling/finishing options passthrough where available <!-- req:sheet-0792 -->
- [ ] Orientation, paper size, margins (see Page Layout) reflected in preview <!-- req:sheet-0793 -->
- [ ] Scaling fit-to-page / % in print settings <!-- req:sheet-0794 -->
- [ ] Headers/footers printed, different first/odd/even pages <!-- req:sheet-0795 -->
- [ ] Print titles repeat rows/columns on each page <!-- req:sheet-0796 -->
- [ ] Gridlines/headings printing options <!-- req:sheet-0797 -->
- [ ] Comments/notes printing (end of sheet / as displayed) <!-- req:sheet-0798 -->
- [ ] Cell errors printing options (displayed, blank, --, #N/A) <!-- req:sheet-0799 -->
- [ ] Black & white, draft quality printing <!-- req:sheet-0800 -->
- [ ] Page breaks manual/automatic, break preview adjustment <!-- req:sheet-0801 -->
- [ ] Print area multiple ranges (each on separate page) <!-- req:sheet-0802 -->
- [ ] Chart sheet / embedded chart printing <!-- req:sheet-0803 -->
- [ ] PDF export identical pagination to print preview <!-- req:sheet-0804 -->
- [ ] Server-side print rendering (client receives rendered pages/PDF) <!-- req:sheet-0805 -->

## Keyboard Shortcuts <!-- req:sheet-0806 -->

- [ ] Navigation: arrows, Ctrl+arrows, Home, Ctrl+Home/End, PageUp/Down, Alt+PageUp/Down, Ctrl+PageUp/Down sheet switch <!-- req:sheet-0807 -->
- [ ] Selection: Shift+arrows, Ctrl+Shift+arrows, Ctrl+A, Ctrl+Space, Shift+Space, F8 extend, Shift+F8 add selection <!-- req:sheet-0808 -->
- [ ] Editing: F2, Enter, Tab, Esc, Backspace/Delete, Ctrl+Enter, Alt+Enter, Ctrl+; / Ctrl+Shift+; <!-- req:sheet-0809 -->
- [ ] Clipboard: Ctrl+X/C/V, Ctrl+Alt+V paste special <!-- req:sheet-0810 -->
- [ ] Formatting: Ctrl+1 format cells, Ctrl+B/I/U, Ctrl+5 strikethrough, Ctrl+Shift+~ / $ / % / ^ / # / @ / ! number formats <!-- req:sheet-0811 -->
- [ ] Fill: Ctrl+D, Ctrl+R, Ctrl+E flash fill <!-- req:sheet-0812 -->
- [ ] Find/Replace/Go To: Ctrl+F, Ctrl+H, Ctrl+G, F5 <!-- req:sheet-0813 -->
- [ ] Insert/delete: Ctrl+Shift++ insert, Ctrl+- delete, Ctrl+9 hide rows, Ctrl+0 hide columns, Ctrl+Shift+9/0 unhide <!-- req:sheet-0814 -->
- [ ] Outline: Alt+Shift+Right/Left group/ungroup, Alt+Shift+= autosum <!-- req:sheet-0815 -->
- [ ] Formulas: F4 reference cycle/repeat, F9 calculate, Shift+F9 sheet calc, Ctrl+` show formulas, Ctrl+Shift+Enter array formula (legacy CSE), Alt+= autosum, Shift+F3 insert function, Ctrl+A/Ctrl+Shift+A function arguments in edit <!-- req:sheet-0816 -->
- [ ] Workbook: Ctrl+N/O/S/W, Ctrl+P print, F12 save as, Ctrl+Z/Y undo/redo, F7 spelling, Alt+F8 macros, Alt+F11 VBA (if supported) <!-- req:sheet-0817 -->
- [ ] Ribbon keytips: Alt + letter sequences for every ribbon command <!-- req:sheet-0818 -->
- [ ] Quick Access Toolbar Alt+1..9 <!-- req:sheet-0819 -->
- [ ] Table/filter: Ctrl+T table, Ctrl+Shift+L filter, Alt+Down filter dropdown / pick list <!-- req:sheet-0820 -->
- [ ] Chart: F11 chart sheet, Alt+F1 embedded chart <!-- req:sheet-0821 -->
- [ ] Comments: Shift+F2 new note, Ctrl+Shift+F2 threaded comment (as Excel) <!-- req:sheet-0822 -->
- [ ] Hyperlink Ctrl+K <!-- req:sheet-0823 -->
- [ ] Name Manager Ctrl+F3, Define Name Ctrl+Shift+F3, Create names from selection <!-- req:sheet-0824 -->
- [ ] Window: Ctrl+F6 switch workbook, Ctrl+F9 minimize, Ctrl+F10 maximize/restore <!-- req:sheet-0825 -->
- [ ] Zoom/mouse: Ctrl+wheel zoom, Ctrl+click multi-select <!-- req:sheet-0826 -->
- [ ] Data: Ctrl+Alt+F5 refresh all, Alt+A.. data keytips <!-- req:sheet-0827 -->
- [ ] Function keys F1 help, F6 pane cycling, F10 keytips, F11 chart, F12 save as <!-- req:sheet-0828 -->
- [ ] Customizable shortcuts status (explicitly decided) <!-- req:sheet-0829 -->
- [ ] Shortcut help / cheat sheet surface <!-- req:sheet-0830 -->

## File Formats & Round-Trip Fidelity <!-- req:sheet-0831 -->

- [ ] .xlsx read: values, formulas, styles, dimensions, merged cells, freeze panes, filters, sorts <!-- req:sheet-0832 -->
- [ ] .xlsx write lossless round-trip of all features in this checklist <!-- req:sheet-0833 -->
- [ ] .xlsm read/write incl. macro (vbaProject) preservation <!-- req:sheet-0834 -->
- [ ] .xlsb binary read/write <!-- req:sheet-0835 -->
- [ ] .xls (BIFF8) read, write with compatibility warnings <!-- req:sheet-0836 -->
- [ ] .xltx/.xltm templates, .xlam add-ins <!-- req:sheet-0837 -->
- [ ] .csv read (delimiter detection, encoding UTF-8/BOM, quoted fields, type inference options) <!-- req:sheet-0838 -->
- [ ] .csv write (active sheet, encoding options, delimiter options) <!-- req:sheet-0839 -->
- [ ] .tsv/.txt fixed-width and delimited import/export <!-- req:sheet-0840 -->
- [ ] .ods read/write (values, formulas translated, styles) <!-- req:sheet-0841 -->
- [ ] .pdf export (see Printing) <!-- req:sheet-0842 -->
- [ ] HTML export/import of sheets/ranges <!-- req:sheet-0843 -->
- [ ] XML spreadsheet 2003 import/export, XML maps (see Data) <!-- req:sheet-0844 -->
- [ ] Charts round-trip: type, series, axes, formatting, data labels, trendlines preserved xlsx↔xlsx and degraded gracefully to ods/xls <!-- req:sheet-0845 -->
- [ ] PivotTables round-trip: cache, layout, fields, calculated fields, styles, slicers/timelines <!-- req:sheet-0846 -->
- [ ] Conditional formatting round-trip: all rule types incl. data bars/color scales/icon sets/formula rules <!-- req:sheet-0847 -->
- [ ] Data validation round-trip: lists (incl. external/named), custom formulas, messages/alerts <!-- req:sheet-0848 -->
- [ ] Defined names round-trip: workbook/sheet scope, hidden, built-in names <!-- req:sheet-0849 -->
- [ ] External links round-trip: cached values, link targets, update settings, broken link handling <!-- req:sheet-0850 -->
- [ ] Tables (ListObjects) round-trip: style, structured refs, total row, calculated columns <!-- req:sheet-0851 -->
- [ ] Images/shapes/SmartArt/drawings round-trip with anchoring <!-- req:sheet-0852 -->
- [ ] Comments/notes/threaded comments round-trip (incl. authors, resolved state) <!-- req:sheet-0853 -->
- [ ] Hyperlinks round-trip (internal, external, email) <!-- req:sheet-0854 -->
- [ ] Protection round-trip: sheet/workbook passwords hashes, edit ranges <!-- req:sheet-0855 -->
- [ ] Print settings/page setup/header-footer round-trip <!-- req:sheet-0856 -->
- [ ] Themes/styles round-trip: theme colors/fonts/effects, cell/table/pivot/slicer styles <!-- req:sheet-0857 -->
- [ ] Custom number formats round-trip verbatim <!-- req:sheet-0858 -->
- [ ] Data model / Power Pivot + DAX measures round-trip <!-- req:sheet-0859 -->
- [ ] Power Query queries (M code, connections, load destinations) round-trip <!-- req:sheet-0860 -->
- [ ] Dynamic array formulas + spill metadata round-trip, _xlfn prefix handling for newer functions <!-- req:sheet-0861 -->
- [ ] LAMBDA/LET and helper functions round-trip <!-- req:sheet-0862 -->
- [ ] Rich data types (stocks/geography/images/checkbox) round-trip <!-- req:sheet-0863 -->
- [ ] Workbook metadata/core properties round-trip, custom properties <!-- req:sheet-0864 -->
- [ ] Very hidden sheets, sheet tab colors, active sheet/cell, selections, zoom, views round-trip <!-- req:sheet-0865 -->
- [ ] Error values and cached formula results stored so viewers without calc show correct values <!-- req:sheet-0866 -->
- [ ] Corrupt/partial file recovery, repair prompt behaviour <!-- req:sheet-0867 -->
- [ ] Large file streaming parse/export server-side without loading all in client <!-- req:sheet-0868 -->

## Performance & Limits <!-- req:sheet-0869 -->

- [ ] Grid limits: 1,048,576 rows × 16,384 columns (XFD) addressable <!-- req:sheet-0870 -->
- [ ] Cell character limit 32,767; formula length 8,192; arguments 255; nested function levels 64 <!-- req:sheet-0871 -->
- [ ] Function argument / array size limits matching Excel <!-- req:sheet-0872 -->
- [ ] Column width max 255, row height max 409 pt, zoom 10%–400% <!-- req:sheet-0873 -->
- [ ] Sheet name 31 chars, workbook sheet count memory-bound <!-- req:sheet-0874 -->
- [ ] Hyperlinks per sheet, conditional format rules, data validation scale tested <!-- req:sheet-0875 -->
- [ ] Virtualized rendering: smooth scroll over 1M rows, viewport-windowed server fetch <!-- req:sheet-0876 -->
- [ ] Fast open of large workbooks (100MB+ xlsx) server-side parse, progressive sheet load <!-- req:sheet-0877 -->
- [ ] Recalculation of 100k+ formula cells within acceptable latency, incremental dirty-only recalc <!-- req:sheet-0878 -->
- [ ] Sort/filter of 1M rows server-side <!-- req:sheet-0879 -->
- [ ] Pivot aggregation over 1M+ rows server-side <!-- req:sheet-0880 -->
- [ ] Power Query refresh over large sources server-side <!-- req:sheet-0881 -->
- [ ] Copy/paste of 100k+ cells, fill of large ranges <!-- req:sheet-0882 -->
- [ ] Undo history depth at least 100 actions <!-- req:sheet-0883 -->
- [ ] Memory limits / graceful degradation errors matching Excel messages where feasible <!-- req:sheet-0884 -->
- [ ] Concurrent editors scale (10+ simultaneous) without diff storms <!-- req:sheet-0885 -->
- [ ] Bandwidth: diff-based updates, no full-sheet resend on edit <!-- req:sheet-0886 -->

## Error Values & Diagnostics <!-- req:sheet-0887 -->

- [ ] #DIV/0! division by zero/empty <!-- req:sheet-0888 -->
- [ ] #N/A not available (NA, lookup miss) <!-- req:sheet-0889 -->
- [ ] #NAME? unknown name/function <!-- req:sheet-0890 -->
- [ ] #NULL! invalid intersection <!-- req:sheet-0891 -->
- [ ] #NUM! invalid numeric (overflow, invalid argument) <!-- req:sheet-0892 -->
- [ ] #REF! invalid reference <!-- req:sheet-0893 -->
- [ ] #VALUE! wrong type <!-- req:sheet-0894 -->
- [ ] #GETTING_DATA external data pending <!-- req:sheet-0895 -->
- [ ] #SPILL! spill range blocked / too large / unknown <!-- req:sheet-0896 -->
- [ ] #CALC! calculation error (empty array, LAMBDA errors) <!-- req:sheet-0897 -->
- [ ] #FIELD! rich data field error <!-- req:sheet-0898 -->
- [ ] #CONNECT! data type connection error <!-- req:sheet-0899 -->
- [ ] #BLOCKED! blocked external content / linked data <!-- req:sheet-0900 -->
- [ ] #UNKNOWN! unrecognized rich data <!-- req:sheet-0901 -->
- [ ] #BUSY! async function pending (where applicable) <!-- req:sheet-0902 -->
- [ ] ##### column too narrow / negative date-time display <!-- req:sheet-0903 -->
- [ ] Circular reference warning + 0 display behaviour <!-- req:sheet-0904 -->
- [ ] Error propagation through dependents matching Excel <!-- req:sheet-0905 -->
- [ ] IFERROR/IFNA/ISERROR/ERROR.TYPE semantics per error type <!-- req:sheet-0906 -->
- [ ] Error indicator smart tags with explanations and fixes <!-- req:sheet-0907 -->

## Custom Number Formats <!-- req:sheet-0908 -->

- [ ] Format code sections: positive;negative;zero;text <!-- req:sheet-0909 -->
- [ ] Placeholders 0, #, ? digit behaviour <!-- req:sheet-0910 -->
- [ ] Decimal point, thousands separator, scaling commas (thousands/millions display) <!-- req:sheet-0911 -->
- [ ] Percent %, scientific E+/E-, fractions ?/? and ?/?? etc. <!-- req:sheet-0912 -->
- [ ] Date codes d/dd/ddd/dddd, m/mm/mmm/mmmm/mmmmm, yy/yyyy, era/locale codes <!-- req:sheet-0913 -->
- [ ] Time codes h/hh, m/mm minutes, s/ss, fractional seconds .0, AM/PM, A/P, elapsed [h]/[m]/[s] <!-- req:sheet-0914 -->
- [ ] Color codes [Red], [Blue], [Color n] etc. <!-- req:sheet-0915 -->
- [ ] Condition codes [>100], [<=...] with sections <!-- req:sheet-0916 -->
- [ ] Currency/locale codes [$€-x-euro], [$$-409], locale IDs in formats <!-- req:sheet-0917 -->
- [ ] Text section @ placeholder, quoted literals, escaped chars, _ (space width), * (repeat fill) <!-- req:sheet-0918 -->
- [ ] Accounting alignment formats _($* #,##0.00_) <!-- req:sheet-0919 -->
- [ ] Custom format manager: create/edit/delete, type list, sample preview <!-- req:sheet-0920 -->
- [ ] Built-in formats cannot be deleted, custom stored in workbook <!-- req:sheet-0921 -->
- [ ] Format code validation/error handling <!-- req:sheet-0922 -->
- [ ] TEXT function using format codes identically to cell formatting <!-- req:sheet-0923 -->

## Themes & Styles (system) <!-- req:sheet-0924 -->

- [ ] Theme color palette: 12 theme colors (lt1/dk1/lt2/dk2/accent1-6/hlink/folHlink) with tint/shade steps <!-- req:sheet-0925 -->
- [ ] Theme fonts major/minor (headings/body) propagation <!-- req:sheet-0926 -->
- [ ] Theme effects (lines/fills) for shapes/charts/SmartArt <!-- req:sheet-0927 -->
- [ ] Cell styles tied to theme update on theme change <!-- req:sheet-0928 -->
- [ ] Table/pivot/slicer/timeline/chart styles tied to theme accents <!-- req:sheet-0929 -->
- [ ] Custom theme save/load (.thmx) and share <!-- req:sheet-0930 -->
- [ ] Style gallery live preview on hover <!-- req:sheet-0931 -->
- [ ] Default workbook template (Book.xltx) / sheet template (Sheet.xltx) concept <!-- req:sheet-0932 -->
- [ ] Normal style modification propagates workbook-wide <!-- req:sheet-0933 -->
- [ ] Style name conflicts on copy between workbooks resolved like Excel <!-- req:sheet-0934 -->

## Grid & Cell Fundamentals <!-- req:sheet-0935 -->

- [ ] Cell selection, active cell, range selection visuals <!-- req:sheet-0936 -->
- [ ] Row/column headers, select all corner, header highlighting of selection <!-- req:sheet-0937 -->
- [ ] Gridlines rendering, cell borders rendering at all zooms <!-- req:sheet-0938 -->
- [ ] Text overflow into adjacent empty cells, truncation by occupied neighbour <!-- req:sheet-0939 -->
- [ ] Wrapped text row auto-height, merged cell text layout <!-- req:sheet-0940 -->
- [ ] Number/date/time/bool/error alignment defaults (numbers right, text left, bool/error center) <!-- req:sheet-0941 -->
- [ ] Scientific display for very large/small numbers in General format <!-- req:sheet-0942 -->
- [ ] Date/time entry parsing by locale, two-digit year pivot rule <!-- req:sheet-0943 -->
- [ ] Fraction entry (0 1/2), percent entry, currency entry parsing <!-- req:sheet-0944 -->
- [ ] Boolean TRUE/FALSE entry and display by locale <!-- req:sheet-0945 -->
- [ ] Leading apostrophe forces text, quote prefix preservation in file <!-- req:sheet-0946 -->
- [ ] Equals sign starts formula; +/− formula entry compatibility <!-- req:sheet-0947 -->
- [ ] Sheet name quoting in references ('My Sheet'!A1) <!-- req:sheet-0948 -->
- [ ] Column letters A..XFD, row numbers, R1C1 headers toggle <!-- req:sheet-0949 -->
- [ ] Frozen pane rendering + split rendering <!-- req:sheet-0950 -->
- [ ] Filter dropdown buttons, table header buttons, pivot field buttons rendering <!-- req:sheet-0951 -->
- [ ] Comment/note indicators, error indicators, data validation dropdown arrow rendering <!-- req:sheet-0952 -->
- [ ] In-cell checkbox rendering and toggling <!-- req:sheet-0953 -->
- [ ] Image in cell rendering/scaling <!-- req:sheet-0954 -->
- [ ] Rich text runs rendering in cell and formula bar <!-- req:sheet-0955 -->
- [ ] Hyperlink styling/visited state <!-- req:sheet-0956 -->
- [ ] Scroll behaviour: wheel, trackpad, keyboard, scrollbar drag with tooltip, touch pan/pinch zoom <!-- req:sheet-0957 -->
- [ ] Selection statistics in status bar live update <!-- req:sheet-0958 -->
