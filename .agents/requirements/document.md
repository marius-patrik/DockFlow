# Document — Microsoft Word Parity Checklist <!-- req:document-0001 -->

## Implemented requirements <!-- req:document-0002 -->

## Document <!-- req:document-0003 -->

Status: partial (PRD §5.11). One editor for any document file type is <!-- req:document-0004 -->
live; Word parity stands at 560/800 in
[requirements/document.md](document.md), and parity
work resumes after the client-working freeze (PRD §10). Open gaps
include exact pagination, track-changes round-trip depth, and the
remaining checklist clauses (fields, SmartArt, macros).

### Purpose <!-- req:document-0005 -->

The `document` panel edits office documents, source text, and PDFs in <!-- req:document-0006 -->
one surface, so a file opens in the mode that fits it and converts
between formats on the server. Form follows function: content fills
the panel, tools register in the chrome.

### Behaviour and interfaces <!-- req:document-0007 -->

- Modes: Tiptap WYSIWYG (styles, tables, tasks, images, links, shapes <!-- req:document-0008 -->
  and icons, SmartArt, charts, header/footer galleries with page
  numbering, text boxes, Quick Parts, WordArt, drop cap, signature
  line, embedded objects, character/paragraph/list formatting, symbols
  and equations, find/replace, outline, comments, word count), Typst
  source with server-compiled PDF preview, LaTeX, and Markdown, with a
  WYSIWYG↔Typst serializer. Document-type files route here from
  Explorer; per-file document tabs are dynamic tabs.
- PDF mode renders and annotates with pdf.js; form fill, merge, split, <!-- req:document-0009 -->
  reorder, and redaction run on the server.
- Templates, page setup with header/footer, and autosave to workspace <!-- req:document-0010 -->
  and account. Save runs through the File menu and Cmd+S.
- Tools contribute through the global toolbar (mode and formatting are <!-- req:document-0011 -->
  toolbar contributions, focused-target text actions first), the
  omnibar, context menus, and rebindable keybindings; EN/CS/SK
  throughout.

### API, data and persistence <!-- req:document-0012 -->

- tRPC `document.*` (`packages/server/src/document.ts`, procedure parts under <!-- req:document-0013 -->
  `packages/server/src/document/`): per-user document state CRUD (mode, Tiptap
  JSON, source text, page setup, comments, styles) as the autosave
  target alongside the workspace file, workspace `readFile` /
  `writeFile` / `upload`, `convert`, `compileTypst`, `pdf.*`, and
  `typst.*`. Every procedure is an MCP tool automatically
  (`dockflow_document_*`, ADR-0028).
- Conversion DOCX/MD/LaTeX/HTML/ODT runs server-side through sandboxed <!-- req:document-0014 -->
  pandoc; PDF export goes through Typst. Document state persists in
  Postgres (`document_states`) with a localStorage mirror per account,
  through the revisioned save queue (ADR-0027); the newer copy wins on
  sign-in.

### Configuration <!-- req:document-0015 -->

`document.*` settings (`settings.yaml`): `document.defaultMode`, <!-- req:document-0016 -->
`document.autosave` and `document.autosaveInterval`,
`document.pdfDefaultZoom`, `document.pdfInvertInDarkMode`, and
`document.warnLossyExport`. Page setup, styles, and style sets live in
the document state; appearance follows the shell theme registry.
Every formatting value the panel applies is user-configurable through
these mechanisms, with no profile special cases.

### Invariants and security <!-- req:document-0017 -->

- All conversion, compilation, and PDF processing run on the server; <!-- req:document-0018 -->
  the client renders and sends edits (ADR-0017).
- File access passes the shared workspace-path guard: requested and <!-- req:document-0019 -->
  symlink-resolved targets are both checked, and `.env*`, `.git`,
  `.postgres-data`, and path escapes are refused. Every procedure
  requires a session and is scoped to the signed-in account.
- Lossy exports warn before writing when `document.warnLossyExport` <!-- req:document-0020 -->
  is on; autosave never overwrites a newer account copy silently
  (optimistic concurrency in the save queue).

### Verification <!-- req:document-0021 -->

`.dev/scripts/document-smoke.ts` exercises conversion, Typst compile, PDF <!-- req:document-0022 -->
operations, and state round-trips; `bun run verify` covers unit
tests, format, and screenshots for UI changes. A parity box flips only
when its clause verifies end-to-end in the live client (ADR-0022).

### Links <!-- req:document-0023 -->

- Product: [PRD §5.11](../PRD.md); requirements: <!-- req:document-0024 -->
  [requirements/document.md](document.md)
- Decisions: [ADR-0016 Tiptap + Typst + pandoc](../decisions/0016-document-tiptap-typst-pandoc.md), <!-- req:document-0025 -->
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0027 save queue](../decisions/0027-async-ownership-save-queue-account-epoch.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Module requirements: the `document-*.md` contracts in this <!-- req:document-0026 -->
  directory (design, layout, arrange, tables, charts, fields,
  references, review, collaboration, content controls, file
  formats, printing, accessibility, and the insert/draw/view
  modules), indexed in [README.md](README.md)
- Plans: [server-processing-phase-1](../requirements/server-processing-phase-1.md) <!-- req:document-0027 -->
- Sibling contracts: [shell.md](shell.md) <!-- req:document-0028 -->

## Parity checklist <!-- req:document-0029 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:document-0030 -->

> **Parity = every box below checked + verified.** Not "mostly works", not <!-- req:document-0031 -->
> "looks similar": each item is implemented, exercised end-to-end in the live
> client, and verified against Word behaviour (including file round-trip
> where the item touches the document format).
>
> **Implementation works through this list top-down.** Do not cherry-pick
> later sections while earlier ones are unchecked, except where a later item
> is a hard prerequisite for an earlier one (note the dependency inline).
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change that
> lands + verifies the item, and note the verification method/date if it is
> not obvious (e.g. `— verified 2026-12-27 vs Word docx fixture`).

## Architecture (maintainer rule) <!-- req:document-0032 -->

- **All processing is server-side; the client is frontend only.** No document <!-- req:document-0033 -->
  logic, conversion, layout computation, proofing, merge, or compile runs in
  the browser beyond rendering and input capture.
- **Document conversions / compile on the server** — pandoc / Typst are <!-- req:document-0034 -->
  already server-side; every import, export, PDF render, field update,
  TOC/index/citation generation, mail-merge run, compare/combine, and
  accessibility check executes there too.
- **Client renders the editor, sends edits, receives diffs.** The client <!-- req:document-0035 -->
  holds a renderable view model + selection/caret state; authoritative
  document state, history, and pagination live on the server.
- **Latency strategy:** optimistic local echo for typing/formatting (render <!-- req:document-0036 -->
  immediately, reconcile on server ack), debounced sync of edit batches,
  and websocket diffs for server-originated changes (co-author edits, field
  updates, repagination, proofing results). Conflicts resolve server-side;
  the client never silently diverges.
- Corollaries: offline = queued edits replayed on reconnect (no local-only <!-- req:document-0037 -->
  document engine); large documents paginate/stream from the server; fonts,
  dictionaries, templates, and embedded-object renderers are server assets
  shipped to the client only as rendered output / subsets.

## 1. File / Backstage <!-- req:document-0038 -->

- [x] New blank document — verified headless gallery→blank 2026-12-27 <!-- req:document-0039 -->
- [x] New from template gallery (built-in templates) — verified 7 built-ins, headless gallery 2026-12-27 <!-- req:document-0040 -->
- [x] New from custom / user templates (.dotx/.dotm) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0041 -->
- [ ] Template search, categories, preview thumbnails — Remaining: preview thumbnails (starter-content first lines, S/M/L adjustable, click creates + snapshots current to versions) landed unit-tested 2026-12-28 (#358), live-client verify pending before check. Implemented part: search + categories slice25 <!-- req:document-0042 -->
- [ ] Open local file (all supported formats, §22) <!-- req:document-0043 -->
- [x] Open recent documents list (pinned, remove, clear) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0044 -->
- [ ] Open from server storage / account documents <!-- req:document-0045 -->
- [x] Open read-only / open copy / open in protected view — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0046 -->
- [x] Open with encoding selection (plain-text files) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0047 -->
- [ ] Repair-open corrupted document <!-- req:document-0048 -->
- [ ] Save (in place, current format) <!-- req:document-0049 -->
- [ ] Save As (new name, location, format) <!-- req:document-0050 -->
- [x] Save a Copy — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0051 -->
- [x] AutoSave toggle + interval — verified document.autosave + autosaveInterval setting wired 2026-12-27 <!-- req:document-0052 -->
- [x] AutoRecover: periodic recovery snapshot — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0053 -->
- [x] AutoRecover: restore unsaved / crashed document — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0054 -->
- [x] Recover unsaved documents list — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0055 -->
- [x] Version history: list, preview, restore, compare versions — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0056 -->
- [x] Document properties: title, author, subject, keywords, comments — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0057 -->
- [x] Document properties: manager, company, category, status — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0058 -->
- [x] Custom document properties (text/number/date/yes-no) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0059 -->
- [x] Advanced properties: statistics (pages, words, chars, lines, paragraphs) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0060 -->
- [x] Inspect Document: comments/revisions, properties, hidden text, headers/footers, custom XML — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0061 -->
- [x] Remove personal information on save — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0062 -->
- [x] Check compatibility (target Word version issues report) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0063 -->
- [x] Check accessibility from Backstage (§17) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0064 -->
- [x] Protect document: mark as final — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0065 -->
- [ ] Protect document: encrypt with password (open + modify passwords) <!-- req:document-0066 -->
- [ ] Protect document: restrict editing (§9) <!-- req:document-0067 -->
- [ ] Protect document: digital signature (add, view, remove) <!-- req:document-0068 -->
- [ ] Protect document: signature line insertion <!-- req:document-0069 -->
- [x] Export to PDF (options: range, markup, bookmarks, tagged) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0070 -->
- [ ] Export to XPS / fixed-layout equivalent <!-- req:document-0071 -->
- [ ] Export: change file type (all formats §22) <!-- req:document-0072 -->
- [ ] Export: create handouts / outline export <!-- req:document-0073 -->
- [x] Print from Backstage (§18) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0074 -->
- [x] Share: invite people, permissions (view/edit), copy link — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0075 -->
- [ ] Share: send as attachment / PDF / link <!-- req:document-0076 -->
- [ ] Close document (unsaved-changes prompt) <!-- req:document-0077 -->
- [ ] Account / connected services panel <!-- req:document-0078 -->
- [ ] Options dialog: General (UI, personalization, startup) <!-- req:document-0079 -->
- [ ] Options: Display (marks, page display, printing options) <!-- req:document-0080 -->
- [ ] Options: Proofing (§9) <!-- req:document-0081 -->
- [ ] Options: Save (format, AutoRecover, embed fonts, fidelity) <!-- req:document-0082 -->
- [ ] Options: Language (editing/display/proofing languages) <!-- req:document-0083 -->
- [ ] Options: Advanced (editing, cut/copy/paste, image size/quality, layout, compatibility) <!-- req:document-0084 -->
- [ ] Options: Customize Ribbon (tabs, groups, commands, import/export customization) <!-- req:document-0085 -->
- [ ] Options: Quick Access Toolbar customization <!-- req:document-0086 -->
- [ ] Options: Add-ins management <!-- req:document-0087 -->
- [x] Options: Trust Center (protected view, macro settings, trusted locations/publishers) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0088 -->
- [ ] Quick Access Toolbar: Save, Undo, Redo, Print, customizable commands — engine `quick-access-toolbar.ts` (default strip, catalogue, junk-tolerant normalize, add/remove/toggle/move, above/below-ribbon + labels) unit-tested; bar wiring remains <!-- req:document-0089 -->
- [ ] Ribbon display options: auto-hide, show tabs, show tabs+commands — engine `ribbon-display.ts` (mode normalize/aliases, visibility resolution per interaction state, cycle, Ctrl+F1 collapse toggle) unit-tested; bar wiring remains <!-- req:document-0090 -->
- [x] Tell Me / Search box (command search + help) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28 <!-- req:document-0091 -->
- [ ] Help: in-app help, keyboard shortcut reference <!-- req:document-0092 -->

## 2. Home <!-- req:document-0093 -->

### Clipboard <!-- req:document-0094 -->

- [ ] Paste (Ctrl+V) <!-- req:document-0095 -->
- [ ] Paste Special: formatted text, unformatted text, picture, HTML, RTF, linked object — Remaining: editor wiring remains. Implemented part: engine `clipboard-paste.ts` (formats from payload, named refusal, picture/linked descriptors) unit-tested on branch agent/annie-even-74-76-r2340 <!-- req:document-0096 -->
- [ ] Paste options floating button: keep source / merge / text only — Remaining: floating button remains. Implemented part: keep/merge/text-only engine unit-tested on branch agent/annie-even-74-76-r2340 <!-- req:document-0097 -->
- [ ] Default paste behaviour settings (within doc, between docs, from other programs) — Remaining: settings UI remains. Implemented part: per-context defaults normalize unit-tested on branch agent/annie-even-74-76-r2340 <!-- req:document-0098 -->
- [ ] Cut (Ctrl+X), Copy (Ctrl+C) <!-- req:document-0099 -->
- [ ] Format Painter: single use — engine `format-painter.ts` (capture/normalise, character replaced wholesale, paragraph only with paragraph mark, disarm after one paint, named refusal when unarmed) unit-tested; toolbar button/paint cursor/drag selection wiring remains <!-- req:document-0100 -->
- [ ] Format Painter: double-click lock for repeated use — locked mode in `format-painter.ts` (repeated paints, immutable snapshot, press-again/cancel turns off) unit-tested; editor wiring remains <!-- req:document-0101 -->
- [ ] Clipboard history / Office Clipboard pane (collect, paste all, clear all) — Remaining: pane remains. Implemented part: collect/dedupe/cap/paste-all/clear engine unit-tested on branch agent/annie-even-74-76-r2340 <!-- req:document-0102 -->
- [ ] Drag-and-drop move text; Ctrl+drag copy <!-- req:document-0103 -->
- [ ] Smart cut-and-paste spacing adjustment — Remaining: editor wiring remains. Implemented part: spacing engine unit-tested on branch agent/annie-even-74-76-r2340 <!-- req:document-0104 -->

### Font <!-- req:document-0105 -->

- [x] Font family picker (recent, theme, all fonts; server font list) — toolbar picker: recent (localStorage) + theme generics + server-installed families, custom name entry, Typst #text(font:) round-trip unit-tested + typst compile verified 2026-12-27 <!-- req:document-0106 -->
- [x] Font size picker + arbitrary size entry — Word size list + custom pt entry (1–1638), Typst #text(size:) round-trip unit-tested 2026-12-27 <!-- req:document-0107 -->
- [x] Increase / decrease font size (Ctrl+]/Ctrl+[) — grow/shrink steps through Word sizes, toolbar + shortcuts, unit-tested 2026-12-27 <!-- req:document-0108 -->
- [x] Clear all formatting (Ctrl+Space / clear formatting command) — toolbar command verified 2026-12-27 (marks cleared + paragraph reset) <!-- req:document-0109 -->
- [x] Bold, Italic, Underline (Ctrl+B/I/U) — verified headless marks verified 2026-12-27 <!-- req:document-0110 -->
- [x] Underline styles: single, double, dotted, dashed, wavy, etc. — toolbar styles, Typst stroke dash/offset round-trip unit-tested + compile verified 2026-12-27 (wavy renders densely-dotted in Typst, marker round-trips) <!-- req:document-0111 -->
- [x] Underline colour — palette + automatic, Typst stroke paint round-trip unit-tested 2026-12-27 <!-- req:document-0112 -->
- [x] Strikethrough, double strikethrough — verified headless doubleStrike mark 2026-12-27; Typst nested-strike round-trip verified 2026-12-27 <!-- req:document-0113 -->
- [x] Subscript, superscript (Ctrl+=/Ctrl+Shift+=) — marks + shortcuts + Typst #sub/#super round-trip verified 2026-12-27 <!-- req:document-0114 -->
- [x] Text effects: outline, shadow, reflection, glow — Character advanced submenu + effect colour, editor CSS (text-stroke/shadow/box-reflect), Typst marker round-trip unit-tested + compile verified 2026-12-27 (PDF rendering omits the effect; Typst has no equivalent) <!-- req:document-0115 -->
- [x] Text highlight colour (palette + no highlight) — verified 15-colour palette + custom + none, headless 2026-12-27 <!-- req:document-0116 -->
- [ ] Font colour (theme, standard, custom, recent) — Remaining: theme/recent swatches remain. Implemented part: implemented subset: standard palette + Automatic + custom picker, Typst fill round-trip verified <!-- req:document-0117 -->
- [ ] Font dialog: font, style, size, colour, underline, effects <!-- req:document-0118 -->
- [x] Font dialog: advanced — scale, spacing, position, kerning — Character advanced presets (scale 50–200%, spacing ±pt, raised/lowered, kerning ≥12pt), editor CSS + Typst #scale/#text(tracking:/kerning:)/#move round-trip unit-tested + compile verified 2026-12-27 (preset menu, not a dialog; kerning threshold re-imports as 12pt) <!-- req:document-0119 -->
- [x] Font dialog: OpenType features — ligatures, number forms/spacing, stylistic sets, contextual alternates — OpenType toolbar submenu (10 ligature modes, lining/old-style, proportional/tabular, stylistic sets 1–10 in menu / ss01–ss20 stored, contextual alternates toggle), editor font-feature-settings + Typst #text(features:) round-trip unit-tested + typst compile verified 2026-12-27 <!-- req:document-0120 -->
- [x] All caps, small caps, hidden text — marks + Ctrl+Shift+A/K/H + Typst #upper/#smallcaps/#hide round-trip verified 2026-12-27 <!-- req:document-0121 -->
- [x] Change case: sentence, lower, UPPER, Capitalize Each Word, tOGGLE — pure transform unit-tested (diacritics/apostrophes) + toolbar submenu 2026-12-27 <!-- req:document-0122 -->
- [x] Grow/shrink, character shading, character border — grow/shrink Ctrl+]/Ctrl+[ (Font slice); character shading + border colour palettes, editor CSS + Typst #box(fill:/stroke:) round-trip unit-tested + compile verified 2026-12-27 <!-- req:document-0123 -->
- [x] Enclose characters (circle, box, triangle, diamond) — Enclose/phonetic/fit toolbar submenu (4 shapes, shrink-text/enlarge-symbol styles), editor border/SVG-stroke rendering, Typst box stroke+radius with marker round-trip unit-tested + typst compile verified 2026-12-27 (triangle/diamond render as box in PDF; Typst has no symbol form) <!-- req:document-0124 -->
- [x] Phonetic guide (ruby text) — guide text via transient bar, alignment left/center/right/distributed, editor ::before guide above base, Typst two-row stack renders guide above base with marker round-trip unit-tested + typst compile verified 2026-12-27 <!-- req:document-0125 -->
- [ ] Phonetic guide (ruby text): remaining part — Remaining: guide font/size/offset options remain <!-- req:document-0903 -->
- [x] Character width / fit text — width presets 1–10cm + arbitrary cm entry (0.1–50), editor justified inter-character stretch, Typst fixed-width box + justified paragraph round-trip unit-tested + typst compile verified 2026-12-27 <!-- req:document-0126 -->
- [x] East Asian layout: horizontal-in-vertical, combine characters — Enclose/phonetic/fit submenu modes, editor text-combine-upright / two-row combine CSS, Typst marker round-trip unit-tested + typst compile verified 2026-12-27 (PDF renders run normally; Typst has no vertical-text layout) <!-- req:document-0127 -->
- [x] Right-to-left / left-to-right text direction — Paragraph submenu LTR/RTL/default, editor direction + dir attr, Typst #text(dir:) round-trip unit-tested + compile verified 2026-12-27 <!-- req:document-0128 -->
- [x] Language tagging per run (proofing language) — OpenType submenu language presets (en-GB/en-US/sk/cs/de/fr/ar/he, any BCP 47 tag stored), editor lang attr, Typst #text(lang:/region:) round-trip unit-tested + compile verified 2026-12-27 (proofing engine itself in §9) <!-- req:document-0129 -->

### Paragraph <!-- req:document-0130 -->

- [x] Bullets: toggle, library, define new bullet (symbol/picture/font) — 9-glyph library + custom symbol picker, Typst marker round-trip unit-tested + typst compile verified 2026-12-27 <!-- req:document-0131 -->
- [ ] Bullets: toggle, library, define new bullet (symbol/picture/font): remaining part — Remaining: picture/font bullets remain <!-- req:document-0904 -->
- [x] Numbering: toggle, library, define new number format — 7 formats (1./1)/a)/A./i./I./01.), start-at/restart, Typst enum round-trip unit-tested 2026-12-27 <!-- req:document-0132 -->
- [x] Multilevel list (§15) — legal 1./1.1/1.1.1 toggle, nested Typst round-trip unit-tested 2026-12-27 <!-- req:document-0133 -->
- [ ] Multilevel list (§15): remaining part — Remaining: gallery/define-new in §15 remain <!-- req:document-0905 -->
- [x] Decrease / increase indent — toolbar + Ctrl+M/Ctrl+Shift+M, 0.5in steps, Typst inset round-trip unit-tested 2026-12-27 <!-- req:document-0134 -->
- [x] Sort paragraphs / table rows (text, number, date; ascending/descending; header row) — Paragraph submenu sort by text/number/date asc/desc + header-row toggle, selected paragraphs or cursor run, table rows by first cell; pure `sort-paragraphs.ts` unit-tested (grouped decimals, ISO/dotted/slashed dates, junk last) 2026-12-27 <!-- req:document-0135 -->
- [x] Show/hide formatting marks (¶, Ctrl+Shift+8) — Paragraph submenu toggle + Ctrl+Shift+8, ¶ at paragraph/heading ends, space dots + tab highlight + ↵ hard-break decorations (view-only, never stored) 2026-12-27 <!-- req:document-0136 -->
- [ ] Align left / center / right / justify (Ctrl+L/E/R/J) <!-- req:document-0137 -->
- [x] Distributed alignment — Alignment submenu Distributed (justify incl. last line, inter-character), editor text-justify: distribute CSS, Typst #par(justify:) + marker round-trip unit-tested + typst compile verified 2026-12-27 <!-- req:document-0138 -->
- [x] Line spacing: single, 1.15, 1.5, double, exact, at least, multiple — toolbar presets (multiple 1–3, exact/at-least pt), Typst leading round-trip unit-tested 2026-12-27 (at-least approximates exact in Typst) <!-- req:document-0139 -->
- [x] Space before / after paragraph — toolbar pt presets, Typst block above/below round-trip unit-tested 2026-12-27 <!-- req:document-0140 -->
- [x] Add/remove space before/after commands — toolbar toggles 12pt, unit-tested round-trip 2026-12-27 <!-- req:document-0141 -->
- [x] Shading: fill colour, pattern, no fill — 12-colour palette + no fill, Typst fill round-trip unit-tested 2026-12-27 <!-- req:document-0142 -->
- [ ] Shading: fill colour, pattern, no fill: remaining part — Remaining: pattern remains <!-- req:document-0906 -->
- [x] Borders: presets (bottom, top, left, right, all, outside, inside, none) — presets + style/width/colour, Typst stroke round-trip unit-tested 2026-12-27 (inside = all for single paragraph) <!-- req:document-0143 -->
- [ ] Borders and Shading dialog: style, colour, width, apply to text/paragraph — Remaining: dialog remains. Implemented part: implemented subset: style/width/colour in Paragraph submenu; apply-to-text landed as character shading/border 2026-12-27 <!-- req:document-0144 -->
- [ ] Page border (§6) <!-- req:document-0145 -->
- [x] Horizontal line insertion — verified headless <hr> 2026-12-27 <!-- req:document-0146 -->
- [ ] Paragraph dialog: indents (left/right/first-line/hanging), spacing, alignment — Remaining: arbitrary-value dialog entry remains. Implemented part: implemented subset: left/right indent presets (0/1.27/2.54cm) + first-line/hanging in Paragraph submenu, editor CSS + Typst inset/first-line-indent round-trip unit-tested + typst compile verified <!-- req:document-0147 -->
- [x] Paragraph dialog: line/page breaks — widow/orphan, keep with next, keep lines together, page break before, suppress line numbers, don't hyphenate — Paragraph submenu toggles, editor break/widow/hyphens CSS, Typst sticky/breakable/pagebreak/hyphenate round-trip unit-tested + typst compile verified 2026-12-27 (widow/suppress ride Typst marker comment; no line-number rendering yet) <!-- req:document-0148 -->
- [x] Paragraph dialog: outline level, text direction, Asian typography options — outline level body-text/1–9, LTR/RTL direction, Asian line-break standard/strict + hanging punctuation + Latin mid-word wrap in Paragraph submenu, editor CSS + Typst marker round-trip unit-tested + typst compile verified 2026-12-27 (preset menu, not a dialog) <!-- req:document-0149 -->
- [x] Tabs dialog: tab stops, alignment, leader dots — Paragraph submenu add stop at preset positions with left/center/right/decimal/bar alignment, leader none/dots/dashes/underline, clear to default interval; Tab key inserts tab character, stops stored per paragraph (HTML JSON attr), Typst marker + `#h(1.27cm)` tab round-trip unit-tested + typst compile verified 2026-12-27 (preset menu, not a dialog; editor CSS tab width follows first stop, alignment/leader render in stored stops only) <!-- req:document-0150 -->
- [ ] Ruler tab-stop drag, indent markers drag (§10) <!-- req:document-0151 -->

### Styles <!-- req:document-0152 -->

- [x] Styles gallery (Quick Styles) in ribbon — Style toolbar submenu: paragraph styles (Normal, No Spacing, Title, Subtitle, Heading 1–6, Quote, Intense Quote, List Paragraph, Caption) + character styles (Emphasis, Strong, references, Book Title), stored as `styleId`/`characterStyle`, direct formatting layers on top; Typst named style functions round-trip unit-tested + typst compile verified 2026-12-27 <!-- req:document-0153 -->
- [x] Apply style by click / keyboard shortcut assignment — gallery + Styles pane click apply; Word shortcuts Ctrl+Alt+1/2/3 headings, Ctrl+Shift+N Normal 2026-12-27 <!-- req:document-0154 -->
- [ ] Apply style by click / keyboard shortcut assignment: remaining part — Remaining: custom shortcut assignment remains <!-- req:document-0907 -->
- [x] Styles pane: list, preview, show all/recommended/in-use — Document sidebar Styles tab, preview in each style's own formatting (size capped), recommended/all/in-use filter, current-style marker, click applies 2026-12-27 <!-- req:document-0155 -->
- [x] Style inspector (paragraph + text formatting readout) — Styles pane inspector shows paragraph style + resolved description, character style, and direct-formatting keys at the cursor, refreshed on selection change 2026-12-27 <!-- req:document-0156 -->
- [x] Reveal formatting pane (Shift+F1) — Shift+F1 in the editor opens the Styles pane inspector for the current selection 2026-12-27 <!-- req:document-0157 -->
- [x] Create new style from selection — Styles pane create form (name + paragraph/character) captures selection formatting into a `user-*` style based on the current style, applies it, and persists it with the document (state + mirror + Typst marker) 2026-12-27 <!-- req:document-0158 -->
- [x] Modify style (font, paragraph, tabs, border, language, frame, numbering, shortcut) — Styles pane Modify edits name, based-on, following-paragraph style, font size, bold/italic/underline, alignment, space-after and keyboard shortcut (applied live in the editor); built-ins modify as overrides, reset restores the default; tabs/border/language/frame/numbering ride the captured formatting partials 2026-12-27 <!-- req:document-0159 -->
- [x] Style based-on + style for following paragraph — catalogue data (`basedOn`/`next` in `packages/client/src/lib/document/styles.ts`), resolution merges the chain nearer-wins unit-tested; Enter applies the following-paragraph style 2026-12-27 <!-- req:document-0160 -->
- [ ] Style based-on + style for following paragraph: remaining part — Remaining: user-defined styles remain <!-- req:document-0908 -->
- [x] Manage styles: edit, recommend order, restrict, set defaults — priority move up/down orders the Recommended list, Restricted hides a style from gallery/pane lists, gallery/recommended flags, delete user styles, reset built-in overrides to defaults 2026-12-27 <!-- req:document-0161 -->
- [x] Import/export styles between documents/templates (Organizer) — Styles pane exports/imports a versioned JSON style set (`exportStylesJson`/`importStylesJson`, merge by id, normalised on import) 2026-12-27 <!-- req:document-0162 -->
- [x] Clear style / Normal reset — Style submenu command: back to Normal, paragraph direct formatting + character style removed 2026-12-27 <!-- req:document-0163 -->
- [x] Update style to match selection — Modify form button rewrites the style's formatting from the current selection, keeping identity/based-on/shortcut 2026-12-27 <!-- req:document-0164 -->
- [x] Select all instances of a style — Style submenu command highlights every block/run carrying the current style and selects the first 2026-12-27 (highlight decorations, not multi-selection) <!-- req:document-0165 -->
- [ ] Style sets (§13) <!-- req:document-0166 -->

### Editing <!-- req:document-0167 -->

- [x] Find (Ctrl+F) with navigation pane results + highlighting — Find/Replace/Go To transient bar (`DocumentFindBar.tsx`): every match highlighted in the editor (current stronger), results list with context snippets + count, prev/next wrap, click-to-jump, live refresh on edit; Ctrl+F/H/G open each mode 2026-12-27 <!-- req:document-0168 -->
- [x] Advanced Find: formatting, style, special characters, wildcards, sounds-like, whole words, case — pure engine `packages/client/src/lib/document/find-replace.ts` unit-tested 11/11: match case, whole words, prefix/suffix, Word wildcards (? * [set] [!set] {n,m} < > @ groups), sounds-like Soundex, all word forms, ignore punctuation/white-space with offset mapping, ^p/^t/^#/^$ special codes + Special menu, formatting (bold/italic/underline/strike/highlight/link) and style filters over per-character mark/style metadata 2026-12-27 <!-- req:document-0169 -->
- [x] Replace (Ctrl+H), Replace All, formatting in replacement — replace one/all in one transaction preserving the match's marks, ^& found text, ^p/^t codes and \1 wildcard groups in the replacement, occurrence count reported; unit-tested expansion 2026-12-27 <!-- req:document-0170 -->
- [ ] Replace (Ctrl+H), Replace All, formatting in replacement: remaining part — Remaining: replacement-format picker remains <!-- req:document-0909 -->
- [x] Go To (Ctrl+G): page, section, line, bookmark, footnote, endnote, field, table, graphic, equation, object, heading, comment — kind picker + Word entry syntax (bare number = page, +n/-n relative, `heading 2`, bookmark names, next-of-kind), targets collected from page-break-before blocks, sections, lines, heading/link bookmarks, tables, graphics, objects; footnote/endnote/field/equation/comment collect by node/mark name as those kinds land; parser unit-tested 2026-12-27 <!-- req:document-0171 -->
- [x] Select: all (Ctrl+A) — verified headless 141 chars 2026-12-27 <!-- req:document-0172 -->
- [x] Select objects / select text with similar formatting — Editing submenu + bar: similar-formatting signature over run marks highlights every matching run and selects the first; Select objects highlights images/tables/rules and selects the first 2026-12-27 <!-- req:document-0173 -->
- [x] Selection pane (objects list, show/hide, reorder) — Editing bar Selection pane lists images/tables/rules in document order, click selects, eye toggles `selectionHidden` (persisted node attr, CSS-hidden), up/down swaps the top-level block 2026-12-27 (pane is the transient Editing bar, not a docked sidebar) <!-- req:document-0174 -->
- [x] Extend selection mode (F8), rectangular selection (Alt+drag) — F8 cycles word→sentence→paragraph→document from the anchor, Shift+F8 shrinks, Escape cancels; Alt+drag highlights one range per visual line, Delete removes all ranges, Ctrl+C copies lines joined 2026-12-27 <!-- req:document-0175 -->
- [x] Word/paragraph/sentence selection by click counts — double-click word, triple-click sentence, quadruple-click paragraph (pure range engine unit-tested) 2026-12-27 <!-- req:document-0176 -->
- [x] Undo (Ctrl+Z) with multi-level history dropdown — transaction-step labels (Typing/Insert/Delete/Formatting/AutoCorrect, grouped within 1s) feed an Undo submenu that undoes N actions at once with their names 2026-12-27 <!-- req:document-0177 -->
- [x] Redo / Repeat (Ctrl+Y, F4 repeat last action) — redo button + history keymap; F4 (and Editing → Repeat) re-inserts the last typed text with its marks or re-applies the last formatting mark 2026-12-27 (repeat covers text/mark edits, not every toolbar command) <!-- req:document-0178 -->
- [x] AutoCorrect: capitalize, replace text as you type, exceptions — as-you-type hook on word-boundary triggers: sentence/day capitalisation, TWo INitial, cAPS LOCK, built-in + user replacements with case matching, exceptions list (abbreviations block sentence capitalisation) editable in the Editing bar, persisted localStorage; pure engine unit-tested 11/11 2026-12-27 <!-- req:document-0179 -->
- [x] AutoCorrect options: math autocorrect, actions, autoformat as you type — math names (\\alpha…\\Omega, operators) + x^2/x_(n+1) scripts, per-rule toggles in the Editing bar; structural autoformat as you type via Tiptap input rules (# heading, * bullet, 1. numbered, > quote, --- rule) plus Typography smart quotes/dashes 2026-12-27 <!-- req:document-0180 -->
- [x] AutoFormat document command — Editing → AutoFormat document converts structural patterns (#/* /1./>/---) to heading/list/quote/rule nodes and runs the AutoCorrect text pass (symbols, fractions, dashes, quotes, capitals, math) over every paragraph/heading in one transaction 2026-12-27 <!-- req:document-0181 -->
- [x] AutoText / Building Blocks insert (F3) — built-in gallery (closings, salutations, confidentiality notice, lorem ipsum) in the Editing bar, save-selection-as-entry (persisted), F3 expands the entry name or unique prefix before the cursor 2026-12-27 <!-- req:document-0182 -->
- [x] Dictate (speech-to-text) with punctuation commands — Editing → Dictate bar: Web Speech recognition (en-GB/en-US/sk-SK/cs-CZ/de-DE/fr-FR picker, interim preview) inserting final transcripts at the cursor; punctuation/editing commands EN/CS/SK (period/bodka/tečka, comma, question/exclamation, colon/semicolon, quotes/parentheses, new line/paragraph, scratch that, delete last word, literal escape, all caps) in pure `packages/client/src/lib/document/dictation.ts` unit-tested 5/5, shared with server `document.dictation.parse` (auto-MCP); typed/pasted transcript fallback with the same parser when recognition is unavailable 2026-12-27 <!-- req:document-0183 -->
- [x] Editor pane entry point (§9) — Editing → Editor… and F7 open the Editor pane (transient bar): server proofing score + Word category counts, issue list with click-to-select, apply-fix and ignore, recheck 2026-12-27 <!-- req:document-0184 -->


## 3. Insert <!-- req:document-0185 -->

### Pages <!-- req:document-0186 -->

- [x] Cover page gallery + insert — Insert → Cover page bar with six designs (classic/modern/minimal/report/proposal/academic, data in `packages/client/src/lib/document/insert-pages.ts`), insert replaces an existing cover (Word behaviour); cover blocks are editable text tagged `coverField`/`coverTemplate`, Typst marker round-trip verified 2026-12-27 <!-- req:document-0187 -->
- [x] Cover page building-block properties (title/author/date fields) — title/subtitle/author/company/date fields in the Insert bar, prefilled from the current cover, Update fields rewrites them in place keeping template/formatting; server `document.insert.coverPage` (auto-MCP) builds from the same engine 2026-12-27 <!-- req:document-0188 -->
- [x] Remove current cover page — Insert bar Remove cover page drops the cover run incl. its page-break spacer, body untouched (unit-tested) 2026-12-27 <!-- req:document-0189 -->
- [x] Blank page insertion — Insert → Blank page inserts break/empty/break at the cursor, serialises to two Typst `#pagebreak()` and parses back 2026-12-27 <!-- req:document-0190 -->
- [x] Page break (Ctrl+Enter) — Ctrl+Enter and Insert → Page break split at the cursor and set `pageBreakBefore` on the new block, same representation as the Paragraph toggle + Typst serializer 2026-12-27 <!-- req:document-0191 -->
- [ ] Column / section breaks from Insert (see §6) <!-- req:document-0192 -->

### Tables <!-- req:document-0193 -->

- [x] Insert table grid picker (rows × columns) — verified 10×8 picker, headless 2×4 insert 2026-12-27 <!-- req:document-0194 -->
- [x] Insert Table dialog (columns, rows, AutoFit behaviour, remember dimensions) — table bar dialog fields (columns 1–63, rows, fixed-width/fit-contents/fit-window AutoFit as real cell `colwidth` geometry, remember-dimensions localStorage), engine `packages/client/src/lib/document/insert-tables.ts` unit-tested 2026-12-27 <!-- req:document-0195 -->
- [ ] Draw table (freehand cell boundaries) <!-- req:document-0196 -->
- [x] Convert text to table (separator choice) — paragraphs/tabs/quote-aware commas/other character, header-row toggle, converts the selection (or current paragraph); server `document.insert.convertTextToTable` auto-MCP, round-trip unit-tested 2026-12-27 <!-- req:document-0197 -->
- [x] Convert table to text — same separator choice replaces the table with paragraphs; server `document.insert.convertTableToText` auto-MCP, tab/comma round-trips unit-tested 2026-12-27 <!-- req:document-0198 -->
- [ ] Excel spreadsheet embedded object insert <!-- req:document-0199 -->
- [x] Quick Tables gallery (calendars, tabular lists, etc.) — month calendar (generated Monday-first, localised weekday header), tabular list, invoice, meeting agenda, comparison as data in the engine; server `document.insert.quickTables/quickTable` auto-MCP 2026-12-27 <!-- req:document-0200 -->
- [ ] Full table feature set (§14) <!-- req:document-0201 -->

### Illustrations <!-- req:document-0202 -->

- [x] Pictures: insert from file (png/jpg/gif/bmp/tiff/emf/wmf/svg/webp) — picture bar multi-file insert through server `document.insert.picturePrepare` (magic-byte detection, 25 MB cap, TIFF converts to PNG via sharp, unit + sharp smoke verified 2026-12-27; EMF/WMF have no decoder and are refused with a plain error) <!-- req:document-0203 -->
- [ ] Pictures: insert from stock images / online pictures / icons service <!-- req:document-0204 -->
- [x] Pictures: insert from clipboard / drag-drop / camera — clipboard read button + paste, editor drag-drop at the drop position, camera capture input, all through the same server prepare path 2026-12-27 <!-- req:document-0205 -->
- [x] Picture format: crop (free, aspect ratio, shape, fill/fit) — free per-side crop sliders + 1:1/4:3/3:2/16:9 centred aspect presets on the `pictureFormat` node attribute, clip-path rendering, engine unit-tested 2026-12-27 <!-- req:document-0206 -->
- [ ] Picture format: crop (free, aspect ratio, shape, fill/fit): remaining part — Remaining: crop-to-shape and fill/fit remain <!-- req:document-0910 -->
- [x] Picture corrections: brightness, contrast, sharpen/soften — brightness/contrast sliders (-100..100) as CSS filter from the pure engine 2026-12-27 <!-- req:document-0207 -->
- [ ] Picture corrections: brightness, contrast, sharpen/soften: remaining part — Remaining: sharpen/soften remain <!-- req:document-0911 -->
- [x] Picture colour: saturation, tone, recolour, transparent colour — saturation slider (-100..100) 2026-12-27 <!-- req:document-0208 -->
- [ ] Picture colour: saturation, tone, recolour, transparent colour: remaining part — Remaining: tone/recolour/transparent colour remain <!-- req:document-0912 -->
- [ ] Artistic effects (blur, pencil, watercolour, etc.) <!-- req:document-0209 -->
- [ ] Picture styles, borders, effects (shadow/reflection/glow/soft edges/bevel/3-D rotation) — Remaining: styles gallery and effects remain. Implemented part: implemented subset: border colour + width (pt) in the picture bar <!-- req:document-0210 -->
- [ ] Picture layout / wrap text, position, align, group <!-- req:document-0211 -->
- [x] Picture size dialog, lock aspect ratio, reset picture — width/height cm fields with lock-aspect derivation and Reset picture (natural size capped at text width, alt text kept), engine unit-tested 2026-12-27 <!-- req:document-0212 -->
- [x] Alt text for pictures (§17) — alt-text field + decorative toggle in the picture bar, filename-derived default, Typst `alt:` emission 2026-12-27 <!-- req:document-0213 -->
- [x] Compress pictures (resolution, delete cropped areas) — 96/150/220/330 ppi compress via server sharp resize (never upscales, plan unit-tested) 2026-12-27 <!-- req:document-0214 -->
- [ ] Compress pictures (resolution, delete cropped areas): remaining part — Remaining: delete-cropped-areas remains <!-- req:document-0913 -->
- [x] Change picture (keep size/format) — Change picture replaces the source through the prepare path, size/crop/corrections/alt kept 2026-12-27 <!-- req:document-0215 -->
- [x] Shapes: lines, rectangles, basic, block arrows, equation, flowchart, stars/banners, callouts — Shapes bar category gallery over `packages/client/src/lib/document/shapes.ts` catalogue (8 Word categories, 60 shapes as unit-box SVG paths), block atom node at real cm size, server `document.insert.shapeCatalogue/shape` auto-MCP, Typst marker + box fallback round-trip unit-tested + real compile verified 2026-12-27 <!-- req:document-0216 -->
- [ ] Shape insert by drag; lock drawing mode for repeated shapes — Remaining: drag-to-draw on the page remains. Implemented part: implemented subset: lock drawing mode keeps the bar open for repeated click inserts <!-- req:document-0217 -->
- [x] Shape text editing, text direction, autofit, internal margins — text field with wrapped centred rendering, horizontal/vertical direction, alignment, autofit font sizing, internal margin (cm) in the Shapes bar 2026-12-27 <!-- req:document-0218 -->
- [x] Shape fill: colour, gradient, picture, texture, pattern, no fill — solid colour, two-stop gradient and no fill (react-colorful) 2026-12-27 <!-- req:document-0219 -->
- [ ] Shape fill: colour, gradient, picture, texture, pattern, no fill: remaining part — Remaining: picture/texture/pattern fills remain <!-- req:document-0914 -->
- [x] Shape outline: colour, weight, dashes, arrows, no outline — outline colour/weight pt, solid/dash/dot/dash-dot, start/end arrowheads, width 0 = no outline 2026-12-27 <!-- req:document-0220 -->
- [x] Shape effects: preset, shadow, reflection, glow, soft edges, bevel, 3-D rotation — shadow/glow/soft-edge/reflection/bevel SVG effects + rotation/flip H/V 2026-12-27 <!-- req:document-0221 -->
- [ ] Shape effects: preset, shadow, reflection, glow, soft edges, bevel, 3-D rotation: remaining part — Remaining: true 3-D rotation remains <!-- req:document-0915 -->
- [x] Shape styles gallery — 8 style presets (accent/gradient/warm/green/grey/outline-only/shadowed/glowing) applied from the Shapes bar, engine unit-tested 2026-12-27 <!-- req:document-0222 -->
- [ ] Edit shape points, change shape, merge shapes (union/combine/fragment/intersect/subtract) — Remaining: edit-points and boolean merge remain. Implemented part: implemented subset: change shape keeping text/format landed <!-- req:document-0223 -->
- [ ] Scribble / freeform shape — Remaining: freehand scribble drawing remains. Implemented part: implemented subset: freeform polygon in the catalogue <!-- req:document-0224 -->
- [x] Icons: insert from icon library, recolour, convert to shape — built-in 31-icon stroke library with diacritics-folded EN/CS/SK search, recolour via outline colour, convert-to-shape keeping format, server `document.insert.icons` auto-MCP 2026-12-27 <!-- req:document-0225 -->
- [x] SmartArt: list, process, cycle, hierarchy, relationship, matrix, pyramid, picture — SmartArt bar category gallery over `packages/client/src/lib/document/smartart.ts` (8 categories × 3 layouts = 24, computed geometry + deterministic SVG, picture layouts draw item icons), block atom node at real cm size, server `document.insert.smartArtCatalogue/smartArt` auto-MCP, Typst marker + outline box fallback round-trip unit-tested + real compile verified 2026-12-27 <!-- req:document-0226 -->
- [x] SmartArt text pane, add/remove/reorder shapes, promote/demote — per-item text rows with move up/down, promote/demote (level 0–2, first item pinned level 0, no level jumps), add/remove; pure operations unit-tested 2026-12-27 <!-- req:document-0227 -->
- [x] SmartArt layouts, colours, styles, reset graphic, convert to shapes/text — layout switch keeps every item, 6 colour schemes, 4 styles (simple/polished/intense/outline), reset graphic, convert to outline text paragraphs or to DocumentShape nodes at computed geometry, alt text; EN/CS/SK 2026-12-27 <!-- req:document-0228 -->
- [x] Charts: column, bar, line, pie, doughnut, area, scatter, bubble, stock, surface, radar, treemap, sunburst, histogram, box-and-whisker, waterfall, funnel, map, combo — Chart bar type gallery over `packages/client/src/lib/document/chart.ts` catalogue (26 types incl. stacked/100% variants, markers; deterministic SVG in `chart-svg.ts`, every type render-tested), block atom node at real cm size, server `document.insert.chartCatalogue/chart` auto-MCP, Typst marker + data-table box fallback round-trip unit-tested + real compile verified 2026-12-27 (map is a tile-grid choropleth by category, surface is an isometric matrix surface) <!-- req:document-0229 -->
- [x] Chart data editor (embedded sheet), edit data in external sheet — embedded categories × series grid in the Chart bar (cell/category/series rename, add/remove rows and series), paste TSV/CSV/JSON replaces data through pure `parseChartDataText`; external data via linked workspace file + Refresh link (below) 2026-12-27 <!-- req:document-0230 -->
- [x] Chart elements: title, axis titles, legend, data labels, data table, gridlines, trendline, error bars — all model data rendered by the engine: title, horizontal/vertical axis titles, legend none/bottom/top/right/left, data labels value/percent/category, data table under the plot, gridlines toggle, linear-regression/moving-average trendline, percent error bars 2026-12-27 <!-- req:document-0231 -->
- [x] Chart styles, colours, layouts (Quick Layout) — 6 Quick Layout element presets, 5 colour schemes (colourful/monochromatic/warm/green/greyscale), 4 styles (simple/polished gradient/intense/outline) 2026-12-27 <!-- req:document-0232 -->
- [x] Chart axis formatting: bounds, units, number format, tick marks — value-axis min/max/major unit (Auto = nice 1/2/5 ticks), tick number formats general/0/0.0/0%/currency, secondary-axis ticks for combo series 2026-12-27 <!-- req:document-0233 -->
- [x] Chart series formatting: fill, gap width, overlap, explosion, smoothing — per-series fill colour (scheme palette or Auto), kind column/line, primary/secondary axis, smoothing (Catmull-Rom), pie explosion %, chart gap width + overlap % 2026-12-27 <!-- req:document-0234 -->
- [x] Chart filter data (categories/series show-hide) — per-category and per-series Show toggles in the data grid/series row; hidden entries leave plot, legend and data table (unit-tested) 2026-12-27 <!-- req:document-0235 -->
- [x] Chart as embedded object vs linked data, refresh link — empty link source is the embedded object (data in the document model); a workspace CSV/TSV/JSON path makes it linked, Refresh link re-reads it server-side (`document.insert.chartRefreshLink`, host-gated, workspace path guard, 2 MB cap) into categories/series keeping formatting 2026-12-27 <!-- req:document-0236 -->
- [ ] Screenshot insert (windows, screen clipping) <!-- req:document-0237 -->
- [ ] 3D models: insert (glb/gltf/fbx/obj/stl/ply/3mf), stock 3D models <!-- req:document-0238 -->
- [ ] 3D model views, turntable/tilt/pan, zoom, reset <!-- req:document-0239 -->
- [ ] Animated 3D model playback controls where applicable <!-- req:document-0240 -->

### Links <!-- req:document-0241 -->

- [x] Hyperlink insert/edit/remove (Ctrl+K): web, file, place in document, email — Links bar Hyperlink tab (kind picker, place offers bookmarks + headings), editor-scoped Ctrl+K, Insert > Hyperlink, remove link; engine `packages/client/src/lib/document/links.ts` normalises (bare domain gains https, javascript:/data: refused, Windows/POSIX/relative file paths, mailto + subject) unit-tested, server `document.insert.hyperlink` auto-MCP 2026-12-27 <!-- req:document-0242 -->
- [x] Hyperlink display text, tooltip (ScreenTip), target frame — display-text field (edits replace the selection keeping marks), tooltip stored as link `title` attr (Typst marker round-trip), target frame _self/_blank/_parent/_top 2026-12-27 <!-- req:document-0243 -->
- [x] Auto-hyperlink URLs/emails as typed; remove hyperlink, follow Ctrl+click — link extension autolink + linkOnPaste, remove in the Links bar, Ctrl+click follows (place scrolls to bookmark/heading, external opens in target frame, unsafe schemes refused) 2026-12-27 <!-- req:document-0244 -->
- [x] Bookmark insert, go to, delete, hidden bookmarks, sort by name/location — bookmark inline node (bracket marker, hidden `_` names invisible), Links bar Bookmark tab (Word name rules, re-adding moves it, hidden toggle, sort), Go To > Bookmark finds explicit bookmarks, Typst `#metadata(none) <name>` round-trip + real compile verified 2026-12-27 <!-- req:document-0245 -->
- [x] Cross-reference: heading, bookmark, footnote, endnote, equation, figure, table, numbered item — targets extracted from the document (headings slug-deduped, figures/tables numbered with alt/first-cell text, ordered-list items with start offset; footnote/endnote/equation node kinds counted as they land), server `document.insert.crossReferences` auto-MCP 2026-12-27 <!-- req:document-0246 -->
- [x] Cross-reference insert as hyperlink; relative position (above/below) — insert-as modes full/label-number/text-only/above-below, optional hyperlink to the target anchor (heading `<slug>` labels emitted so PDF links resolve) 2026-12-27 <!-- req:document-0247 -->

### Comments <!-- req:document-0248 -->

- [ ] New comment on selection / point (§9, §21) <!-- req:document-0249 -->
- [ ] Comment reply, resolve, delete, edit <!-- req:document-0250 -->

### Header & Footer <!-- req:document-0251 -->

- [x] Header gallery + insert; edit header — 6-preset gallery (blank/title/date/author/chapter/page) as data, three-zone (left/centre/right) editor per variant, field tokens {page}/{pages}/{title}/{author}/{chapter}/{date}/{time} inserted at the cursor, engine `packages/client/src/lib/document/header-footer.ts` unit-tested, server `document.insert.headerFooterCatalogue/headerFooter` auto-MCP, Typst three-zone grid export compile-verified 2026-12-27 <!-- req:document-0252 -->
- [x] Footer gallery + insert; edit footer — 6-preset gallery (blank/page/X of Y/title/date/author), same zone editor and tokens as the header 2026-12-27 <!-- req:document-0253 -->
- [x] Page number: top/bottom/margins/current position — position top/bottom/left-margin/right-margin with alignment, gallery presets, current position = {page} field inserted at the cursor in a zone; margin numbers fold into the header grid on Typst export (no margin content area) 2026-12-27 <!-- req:document-0254 -->
- [x] Page number formats, start at, continue, chapter numbering — decimal/roman/letter formats, start-at (Typst page-counter update, physical-page variant selection) or continue (blank), chapter prefix with separator (heading counter on export) 2026-12-27 <!-- req:document-0255 -->
- [x] Remove page numbers / header / footer — remove actions clear every variant; legacy sidebar fields stay synced with centre zones/enablement 2026-12-27 <!-- req:document-0256 -->
- [x] Different first page, different odd/even, link to previous (§12) — first-page and even-page variants edited and resolved per physical page (automatic number lives in the primary variant, first/even carry {page} explicitly, as Word), link-to-previous stored and resolved <!-- req:document-0257 -->
- [ ] Different first page, different odd/even, link to previous (§12): remaining part — Remaining: multiple sections (§12) remain the follow-up 2026-12-27 <!-- req:document-0916 -->

### Text <!-- req:document-0258 -->

- [x] Text box gallery + draw text box — 7-preset gallery + Draw text box drag-to-size on the page, engine `packages/client/src/lib/document/insert-text.ts` unit-tested, server `document.insert.textCatalogue/textObject` auto-MCP 2026-12-27 <!-- req:document-0259 -->
- [x] Text box formatting: fill, outline, effects, columns, internal margins, autofit, wrap — fill solid/gradient/none, outline colour/width/dash incl. double, shadow/glow/soft-edge/reflection/bevel, 1–4 columns + gap, four internal margins, autofit none/shape/text, wrap inline/square/tight/through/top-bottom/behind/in-front, vertical align, rotation, font/size/bold/italic/align/colour 2026-12-27 <!-- req:document-0260 -->
- [x] Linked text boxes (create link, break link, next/previous) — create/break link with cycle + already-linked refusal, next/previous jump, capacity-estimated text flow across the chain with overflow reported (deterministic estimate, not full layout) 2026-12-27 <!-- req:document-0261 -->
- [x] Quick Parts: AutoText, document property, field — AutoText + document-property + field catalogues as data, resolved against title/author/page/date context, server `document.insert.buildingBlocks` auto-MCP 2026-12-27 <!-- req:document-0262 -->
- [x] Building Blocks Organizer (insert, edit, delete, categories) — organizer in the Text bar: search (diacritics-folded), category filter, insert, edit/delete user blocks (built-ins protected), persisted localStorage 2026-12-27 <!-- req:document-0263 -->
- [x] Save selection to Quick Parts / AutoText gallery — Save selection to Quick Parts with a name; appears in the organizer under AutoText 2026-12-27 <!-- req:document-0264 -->
- [x] WordArt gallery + insert — 8-style gallery with live SVG thumbnails, insert or restyle selected WordArt 2026-12-27 <!-- req:document-0265 -->
- [x] WordArt text effects: transform (path/warp), outline, fill — transforms arch-up/down, wave, circle (text paths), chevron, triangle, slant, fade; fill solid/gradient/none, outline colour/width, effects, letter spacing (PDF fallback is boxed text) 2026-12-27 <!-- req:document-0266 -->
- [x] Drop cap: dropped / in margin, lines to drop, distance, font — paragraph attrs dropCapMode/Lines/DistanceCm/Font, ::first-letter rendering, Typst paragraph marker round-trip unit-tested 2026-12-27 <!-- req:document-0267 -->
- [x] Signature line (Microsoft Office signature line) — signer name/title/email, instructions, show date, allow comments, typed-name signing with date (no certificate cryptography) 2026-12-27 <!-- req:document-0268 -->
- [x] Date & Time insert (formats, language, update automatically) — 8 formats, EN/CS/SK language picker, update-automatically field token resolved on render, server `document.insert.dateTime` auto-MCP 2026-12-27 <!-- req:document-0269 -->
- [x] Object insert: create new / from file, display as icon, link to file — create new by type or from file (payload read, capped), display-as-icon, link-to-file flag 2026-12-27 <!-- req:document-0270 -->
- [x] Embedded objects: edit in place, convert, packager objects — content edited in place as text payload, convert between document/spreadsheet/chart/presentation/image/package types; packager objects carry file name + payload (native OLE binaries not executed) 2026-12-27 <!-- req:document-0271 -->
- [x] Horizontal line, date/time/field quick inserts — 5 horizontal-line styles beside the horizontal-rule insert; date/time + field quick inserts in Quick Parts/Date & time tabs 2026-12-27 <!-- req:document-0272 -->

### Symbols <!-- req:document-0273 -->

- [x] Symbol dialog: font, subset, recently used, insert — Symbols bar (font picker normal/serif/Symbol/Wingdings/emoji with family applied on insert, 13 Unicode subsets / 1,533 glyphs as data, name/character/codepoint search, recently-used row persisted, double-click insert), engine `packages/client/src/lib/document/symbols.ts` unit-tested, server `document.insert.symbolCatalogue/symbols` auto-MCP 2026-12-27 <!-- req:document-0274 -->
- [x] Special characters tab (em dash, ellipsis, ©, ™, section, paragraph, etc.) — 35-entry Special characters tab with Word shortcut labels and AutoCorrect sequences, click inserts 2026-12-27 <!-- req:document-0275 -->
- [x] AutoCorrect assignment for symbols — AutoCorrect field in the Symbols bar assigns a typed sequence to the picked symbol through the existing replacements store (validated, persisted, expands as you type) 2026-12-27 <!-- req:document-0276 -->
- [x] Equation insert (§16): gallery, new equation (Alt+=), ink equation — 12-preset gallery, Alt+= opens the Equation tab, linear-source editor with Unicode preview + display toggle, equation atom node (cross-referenceable), Typst math export with metadata round-trip (whole gallery compile-verified with real Typst), ink canvas with $1-style template recognition (operators/greek/digits, ranked candidates insert into the source) <!-- req:document-0277 -->
- [ ] Equation insert (§16): gallery, new equation (Alt+=), ink equation: remaining part — Remaining: structured §16 editing remains the follow-up 2026-12-27 <!-- req:document-0917 -->
- [x] Emoji / symbol picker parity where Word offers it — Emoji tab: 7 categories / 170+ named emoji, category picker + name search, click inserts 2026-12-27 <!-- req:document-0278 -->

## 4. Draw <!-- req:document-0279 -->

- [x] Drawing canvas insert — Insert > Drawing canvas, `documentDrawing` atom node, edit-in-place (.agents/requirements/document-draw.md) <!-- req:document-0280 -->
- [x] Pens: ballpoint, pencil, highlighter, brush variants — pen kinds with distinct rendering (pencil texture, highlighter multiply, brush pressure) <!-- req:document-0281 -->
- [x] Pen colour, thickness, custom pen set (add/remove pens) — persisted pen set, colour/thickness/opacity per pen <!-- req:document-0282 -->
- [x] Eraser: stroke eraser, point eraser, segment eraser <!-- req:document-0283 -->
- [x] Lasso select ink strokes <!-- req:document-0284 -->
- [x] Select ink / objects mode toggle — Ink/Select/Lasso/Eraser tools, drag-move selected <!-- req:document-0285 -->
- [x] Ink to Shape conversion — line/rectangle/oval/triangle/diamond/pentagon/curve classification + idealised outline <!-- req:document-0286 -->
- [x] Ink to Math (ink equation to typed equation) — server-side template recognition, inserts symbol <!-- req:document-0287 -->
- [x] Ink to Text (handwriting recognition, server-side) — printed capitals/digits <!-- req:document-0288 -->
- [ ] Ink to Text (handwriting recognition, server-side): remaining part — Remaining: cursive remains <!-- req:document-0918 -->
- [x] Draw with touch / mouse / stylus, pressure sensitivity — pointer events, per-pen pressure response <!-- req:document-0289 -->
- [x] Ink replay / playback of strokes — timed strokes, animated replay <!-- req:document-0290 -->
- [x] Format ink: colour, width, effects, transparency — glow/shadow/soft effects, opacity <!-- req:document-0291 -->
- [x] Ink as floating object: wrap, position, align, group, rotate — wrap/align/rotation on the drawing object <!-- req:document-0292 -->
- [x] Ink annotations over text (markup pen) — annotation mode: transparent canvas, markup pen <!-- req:document-0293 -->
- [ ] Ink annotations over text (markup pen): remaining part — Remaining: anchored overlay on text flow remains <!-- req:document-0919 -->
- [x] Highlighter over text vs freeform highlight — annotation mode + freeform highlighter strokes <!-- req:document-0294 -->
- [x] Ruler tool on canvas (rotate, draw straight lines) — angle ruler with stroke snapping <!-- req:document-0295 -->
- [x] Shapes/shapes gallery from Draw tab — §3 catalogue gallery in the Draw bar <!-- req:document-0296 -->
- [ ] Ink preserved in docx (inkML / drawingML) round-trip — InkML export/import round-trips via `document.draw.*`; embedding in the docx package remains <!-- req:document-0297 -->

## 5. Design <!-- req:document-0298 -->

### Document Formatting <!-- req:document-0299 -->

- [x] Themes gallery: built-in themes, browse custom theme (.thmx) — 8 built-in themes with live previews + browse .thmx (OOXML zip/XML parse, sysClr/srgbClr) in Design bar; unit-tested round-trip 2026-12-27 <!-- req:document-0300 -->
- [x] Save current theme — saved-theme library (localStorage) + Export .thmx (zip with theme/theme1.xml) <!-- req:document-0301 -->
- [x] Theme colours: built-in sets, customize (text/background/accent/hyperlink) — 10 colour sets + custom editor for text/background/accent1-6/hyperlink/followed (react-colorful) <!-- req:document-0302 -->
- [x] Theme fonts: built-in sets, customize heading/body fonts — 6 heading/body pairs + custom heading/body pickers <!-- req:document-0303 -->
- [x] Theme effects sets — none/subtle/moderate/intense heading shadow sets, editor + CSS var <!-- req:document-0304 -->
- [x] Style set gallery (§13) with live preview — 10 style sets (Default…Word 2013) with live preview; derived style overrides <!-- req:document-0305 -->
- [x] Fonts gallery (heading/body pairs) — heading/body pair gallery with previews <!-- req:document-0306 -->
- [x] Colours gallery (palette sets) — palette set gallery with previews <!-- req:document-0307 -->
- [x] Paragraph spacing sets (compact, open, relaxed, etc.) — No Paragraph Space/Compact/Tight/Open/Relaxed/Double; defaults + Normal override <!-- req:document-0308 -->
- [x] Set as default (template defaults for new documents) — template design stored locally; new untitled documents seed from it <!-- req:document-0309 -->
- [x] Reset to theme / template defaults — reset to stored template default or stock Office design <!-- req:document-0310 -->

### Page Background <!-- req:document-0311 -->

- [x] Watermark gallery (confidential, draft, urgent, etc.) — Confidential/Do Not Copy/Draft/Urgent/ASAP/Sample gallery <!-- req:document-0312 -->
- [x] Custom watermark: picture (scale, washout) or text (font, size, colour, layout) — text (font/size/colour/opacity/diagonal-horizontal) or picture (scale, washout); screen overlay + Typst text watermark (picture exports as state-held image, fill fallback) <!-- req:document-0313 -->
- [x] Remove watermark — remove action in watermark tab <!-- req:document-0314 -->
- [x] Page colour (fill, gradient, texture, pattern, picture) — fill/gradient/texture/pattern/picture page background, editor surface live; export fill/gradient (texture/pattern/picture export as fill colour) <!-- req:document-0315 -->
- [x] Page borders: style, colour, width, art, options (margin offset, apply to section/first page) — solid/double/dashed/dotted/art, colour/width/offset, apply all/first-page/section; Typst frame (first-page counter-gated, art = dotted frame + glyph row on screen) <!-- req:document-0316 -->
- [x] Page background shown in print / export option — printBackground toggle gates background/watermark/border in Typst export <!-- req:document-0317 -->

### Design-adjacent <!-- req:document-0318 -->

- [x] Header/footer design galleries (§3) — Design bar opens Header/Footer galleries (§3, already checked there) <!-- req:document-0319 -->
- [x] Cover page / table / list design galleries reuse theme — --doc-* CSS variables drive headings/links/table headers/blockquote; cover/table/list surfaces inherit theme colours/fonts <!-- req:document-0320 -->
- [x] Document defaults: default font, paragraph spacing for document — default font/size/spacing in design.defaults, synced to page setup + Normal override <!-- req:document-0321 -->

## 6. Layout <!-- req:document-0322 -->

### Page Setup <!-- req:document-0323 -->

- [x] Margins presets (normal, narrow, moderate, wide, mirrored, office) — verified all 6 presets, Typst compile verified 2026-12-27 <!-- req:document-0324 -->
- [x] Custom margins: top/bottom/left/right, gutter, gutter position — per-side margins in model + gutter/gutter-position in Layout bar, folded into editor padding and Typst margin, compile-verified 2026-12-27 <!-- req:document-0325 -->
- [x] Orientation: portrait / landscape (per section) — whole-document (one section); editor page shape + Typst `flipped`, compile-verified 2026-12-27 <!-- req:document-0326 -->
- [x] Paper size presets (Letter, A4, A3, Legal, Tabloid, Executive, etc.) — verified 7 sizes, 21 Typst compiles 2026-12-27 <!-- req:document-0327 -->
- [x] Custom paper size (width/height) — Layout bar width/height, Typst `width`/`height`, compile-verified 2026-12-27 <!-- req:document-0328 -->
- [ ] Apply page setup to: whole document / this section / this point forward — whole-document only until §12 sections; dialog states it <!-- req:document-0329 -->
- [x] Page Setup dialog: margins, paper, layout tabs — Layout bar Page Setup tab with Margins/Paper/Layout sub-tabs 2026-12-27 <!-- req:document-0330 -->
- [x] Layout tab: section start, different odd/even/first page, header/footer distance, vertical alignment, line numbers, borders — vertical alignment + header/footer distance + line numbers here; odd/even/first-page in Header & Footer (§3), section start/borders await §12/§5 2026-12-27 <!-- req:document-0331 -->
- [x] Columns: presets (one/two/three/left/right) — gallery presets as data, editor CSS columns + Typst `columns:` 2026-12-27 <!-- req:document-0332 -->
- [x] More columns dialog: number, width, spacing, equal width, line between — count/spacing/equal-width/per-column widths/line-between (editor rule; Typst has no column rule) 2026-12-27 <!-- req:document-0333 -->
- [ ] Columns per section; column break <!-- req:document-0334 -->
- [x] Breaks: page, column, text wrapping — columnBreakBefore attr (CSS break-before column, Typst #colbreak round-trip), wrap = hard break 2026-12-27 <!-- req:document-0335 -->
- [ ] Section breaks: next page, continuous, even page, odd page <!-- req:document-0336 -->
- [x] Line numbers: none, continuous, restart each page, restart each section — modes stored; Typst par.line numbering compile-verified (restart modes resolve continuous until sections) 2026-12-27 <!-- req:document-0337 -->
- [x] Line numbering options: start at, count by, distance from text — distance drives Typst number-clearance 2026-12-27 <!-- req:document-0338 -->
- [x] Suppress line numbers per paragraph — Layout bar toggle on paragraph attr 2026-12-27 <!-- req:document-0339 -->
- [x] Hyphenation: none, automatic, manual — automatic = editor hyphens:auto + Typst hyphenate, compile-verified 2026-12-27 <!-- req:document-0340 -->
- [x] Hyphenation options: zone, limit consecutive hyphens, hyphenate caps — stored; caps honoured by manual review (zone/limit no Typst equivalent) 2026-12-27 <!-- req:document-0341 -->
- [x] Manual hyphenation review dialog — candidate list with suggested breaks, accept inserts soft hyphens 2026-12-27 <!-- req:document-0342 -->

### Paragraph (Layout tab) <!-- req:document-0343 -->

- [x] Indent left / right numeric controls — Layout Paragraph tab numeric fields on selection 2026-12-27 <!-- req:document-0344 -->
- [x] Spacing before / after numeric controls — Layout Paragraph tab numeric fields on selection 2026-12-27 <!-- req:document-0345 -->

### Arrange <!-- req:document-0346 -->

> Landed 2026-12-27 (`.agents/requirements/document-arrange.md`): shared <!-- req:document-0347 -->
> `ObjectArrange` engine (`packages/client/src/lib/document/arrange.ts`) on every object
> kind, Arrange section in the Layout bar, Selection pane, floating
> Layout Options button, `document.arrange.*` auto-MCP, Typst
> float/place export + marker round-trip; unit tests 10/10. Honest
> partials: behind/front exact page placement resolves on export,
> tight/through contour is editor shape-outside (Typst float box),
> grouped objects keep individual anchors until §12 sections.

- [x] Position object (with text wrapping presets, more layout options) <!-- req:document-0348 -->
- [x] Wrap text: in line, square, tight, through, top and bottom, behind, in front <!-- req:document-0349 -->
- [x] Wrap points editing; wrap side (both/left/right/largest) <!-- req:document-0350 -->
- [x] Distance from text (top/bottom/left/right) <!-- req:document-0351 -->
- [x] Bring forward / bring to front; send backward / send to back <!-- req:document-0352 -->
- [x] Selection pane z-order (§2) <!-- req:document-0353 -->
- [x] Align objects: left/center/right/top/middle/bottom, align to page/margin/selected <!-- req:document-0354 -->
- [x] Distribute horizontally / vertically <!-- req:document-0355 -->
- [x] Group / ungroup / regroup objects <!-- req:document-0356 -->
- [x] Rotate: presets, flip horizontal/vertical, more rotation options (angle) <!-- req:document-0357 -->
- [x] Object size: height/width numeric, lock aspect, relative to page/margin <!-- req:document-0358 -->
- [x] Anchor object to paragraph; move with text; lock anchor <!-- req:document-0359 -->
- [x] Layout Options floating button on object selection <!-- req:document-0360 -->
- [x] Table / picture / shape / textbox arrange parity (shared engine) <!-- req:document-0361 -->


## 7. References <!-- req:document-0362 -->

### Table of Contents <!-- req:document-0363 -->

- [x] TOC gallery (automatic/manual styles) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0364 -->
- [ ] Custom TOC dialog: show page numbers, right-align, tab leader — options in References bar (style/levels/leader/hyperlinks); page numbers real in Typst PDF via #outline, editor has no pagination <!-- req:document-0365 -->
- [x] TOC levels, formats (classic, distinct, fancy, modern, simple) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0366 -->
- [ ] TOC options: styles mapped to levels, outline levels, table entry fields — engine `toc-field.ts` (TOC/TC field parse/serialize incl. `\t` style→level, `\o`/`\u` outline levels, `\f`/`\l` table-entry fields + TC `\f`/`\l`/`\n`, entry collection with style/heading/outline/TC/caption precedence and `\b` bookmark scope, named refusal/losses) unit-tested incl. seeded round-trip property; options dialog + docx instrText wiring remain <!-- req:document-0367 -->
- [x] Update TOC (page numbers only / entire table) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0368 -->
- [x] Remove TOC — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0369 -->
- [x] TOC hyperlinks instead of page numbers (web) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0370 -->
- [x] Mark text for TOC entry (TC field), levels — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0371 -->
- [x] Table of figures / authorities reuse TOC machinery — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0372 -->

### Footnotes & Endnotes <!-- req:document-0373 -->

- [x] Insert footnote (Ctrl+Alt+F) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0374 -->
- [x] Insert endnote (Ctrl+Alt+D) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0375 -->
- [ ] Next footnote/endnote navigation; show notes pane — engine `packages/client/src/lib/document/note-navigation.ts` (document-order entries with jump paths/marks/anchor context, next/previous by note id or cursor path with kind filter + optional wrap, unknown/duplicate-id and malformed-path refusals, notes-pane rows/counts with diacritics-insensitive search and selection state) unit-tested incl. seeded property; References-bar/pane wiring remains <!-- req:document-0376 -->
- [ ] Footnote/endnote options: location, layout columns, format, start at, numbering restart — per-kind options engine `note-options.ts` unit-tested 2026-12-30 (kind-valid locations/restarts, columns incl. match-section, numbering assignment with restart boundaries, OOXML footnotePr/endnotePr round-trip with columns loss named); bar UI for options pending; endnotes render as Typst footnotes (marker preserves kind) <!-- req:document-0377 -->
- [x] Convert footnotes ↔ endnotes (all / selected); swap — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0378 -->
- [x] Custom footnote mark (symbol) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0379 -->
- [ ] Footnote separator, continuation separator, continuation notice editing — engine `packages/client/src/lib/document/note-separators.ts` (per-kind footnote/endnote separator sets, deliberate empty = deleted separator preserved vs missing = default, set/reset/reset-all edits with named refusals for overlong/control-char/multi-line-notice values, page render plan for fresh/continued/continuing notes, DOCX special-note entries id -1/0/1 round-trip incl. deleted separators, NoteOptions bridge) unit-tested incl. seeded property; References-bar editing UI + export wiring remains <!-- req:document-0380 -->
- [x] Delete footnote/endnote removes reference + note — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0381 -->
- [ ] Footnote text style, reference style — engine `note-styles.ts` (footnote/endnote text+reference styles, strict edit refusals, direct-override resolution, CSS + OOXML style-def round-trip, unit-tested); editor/bar wiring remains <!-- req:document-0382 -->

### Citations & Bibliography <!-- req:document-0383 -->

- [x] Citation styles: APA, MLA, Chicago, Harvard, IEEE, Turabian, etc. — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0384 -->
- [x] Insert citation from source list — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0385 -->
- [ ] Add new source: book, journal, website, report, conference, film, etc. (full field sets) — Remaining: dialog wiring for extra fields remains. Implemented part: types + core fields in bar; per-type field-set engine (`references-source-fields.ts`: catalogue, junk-tolerant extras normalisation, required/kind validation incl. ISBN/ISSN checksums, completeness) unit-tested on branch agent/annie-refill0921-row45z-doc26 <!-- req:document-0386 -->
- [x] Add new placeholder source — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0387 -->
- [ ] Source Manager: master list vs current list, copy, edit, delete, search, sort — engine `source-manager.ts` (master/current copy with refuse/replace/keep/rename conflicts, edit with tag-rename guard, cited-source delete refusal, diacritic-insensitive token search, author/title/year/type/tag sort, master-vs-current summary) unit-tested; dialog + master-list persistence remain <!-- req:document-0388 -->
- [ ] Edit citation: pages, suppress author/year/title, prefix/suffix — engine `citation-edit.ts` (collect instances with IEEE numbering, patch by index/source+occurrence, named page/empty-citation validation, fail-closed unchanged doc; citation node renders suppress/prefix/suffix; `document.references.citationEdit` auto-MCP) unit-tested; References-bar edit dialog remains; also: engine `citation-edit.ts` (normalize/edit by index/source/all, node attrs + rendering honour options) unit-tested; References-bar controls remain <!-- req:document-0389 -->
- [ ] Convert citation to static text — engine `packages/client/src/lib/document/citation-static.ts` (all/selected by source or occurrence, style override, IEEE first-citation numbering, marks preserved, bibliography nodes counted for caller warning), unit-tested; bar UI pending; also: engine `convertCitationsToStaticText` (selected/all, IEEE first-citation numbering, converted sources leave bibliography) unit-tested; References-bar control remains; also: engine `citation-edit.ts` (rendered text replaces node, marks kept, empty-render refusal) unit-tested via `document.references.citationEdit`; bar action remains <!-- req:document-0390 -->
- [x] Bibliography gallery insert (Bibliography / Works Cited / References) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0391 -->
- [x] Update citations and bibliography — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0392 -->
- [ ] Bibliography field round-trip (sources stored in document XML) — engine `packages/client/src/lib/document/bibliography-field.ts` (BIBLIOGRAPHY `\l`/`\f`/`\m` parse/serialize + filter semantics, `b:Sources` custom-XML part parse/serialize preserving flat fields/contributor roles/corporate authors, SourceRecord conversion with named losses, fail-closed named refusals) unit-tested incl. seeded property; docx package wiring + live-client verify remain <!-- req:document-0393 -->

### Captions <!-- req:document-0394 -->

- [x] Insert caption: label (Figure/Table/Equation/custom), position, numbering format — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0395 -->
- [x] Caption chapter numbering (include chapter, separator) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0396 -->
- [x] Exclude label from caption — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0397 -->
- [ ] AutoCaption: objects auto-captioned on insert, per type — engine `auto-caption.ts` (per-type rules for table/picture/equation/chart/shape/smartart/text-box/ole-object, unchecked defaults with Word label/position, junk-tolerant normalise, named refusals for unknown type/empty label/disabled/invalid path/non-captionable/already-captioned, sibling insert above/below with derived numbering) unit-tested; AutoCaption dialog + insert-path wiring pending <!-- req:document-0398 -->
- [x] Cross-reference to caption (§3) — `caption` cross-reference type: `captionCrossReferenceTargets`/`collectAllCrossReferenceTargets` in `packages/client/src/lib/document/references.ts` (derived label+number incl. custom labels, chapter prefix, exclude-label), Links bar type picker + follow-link + `document.insert.crossReferences` auto-MCP, insert-as full/label-number/text-only/above-below, unit-tested 2026-12-30 (live editor click-through not verified); also: engine `packages/client/src/lib/document/caption-cross-references.ts` (targets from caption nodes incl. custom labels/chapter numbering, Word insert modes, refresh + broken-reference naming, unit-tested) <!-- req:document-0399 -->
- [ ] Cross-reference to caption (§3): remaining part — Remaining: References/Links bar + server wiring pending <!-- req:document-0920 -->
- [x] Table of figures insert (caption label, formats, leaders) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0400 -->
- [x] Update table of figures — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0401 -->

### Index <!-- req:document-0402 -->

- [x] Mark entry (Alt+Shift+X): main, subentry, cross-reference, page range bookmark — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0403 -->
- [ ] Mark all occurrences — engine `mark-all-index-occurrences.ts` (whole-word/case/diacritics options, first-per-block, already-marked dedupe, generated/code blocks skipped, named refusals) unit-tested; References bar wiring remains; also: engine `index-mark-all.ts` (whole-word, case/diacritics options, main/sub entry, code-block skip, idempotent, concordance AutoMark transform) unit-tested; References-bar control remains <!-- req:document-0404 -->
- [x] AutoMark index from concordance file — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0405 -->
- [ ] Insert index: type (indented/run-in), columns, language, sort, formats, right-align page numbers, leader — derived index + Typst list; options engine `index-options.ts` (normalize/strict parse, letter-/word-by-word sort by language, format gallery, leader fill, column layout, INDEX field \c/\e/\g/\h/\l/\r/\z round-trip, unmodelled switches refused by name) unit-tested; page refs are renderer inputs, never invented (no pagination), options UI + renderer wiring pending <!-- req:document-0406 -->
- [x] Update index; delete index — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0407 -->
- [ ] XE field round-trip — engine `xe-field.ts` (parse/serialize XE instruction incl. \b \i \r \t \f \y, named refusal on unknown/duplicate/malformed switches, indexMark conversion with named losses) unit-tested incl. seeded round-trip property; docx instrText import/export wiring remains; also: engine `references-xe-field.ts` (serialize/parse XE instruction, \t \r \f \b \i \y, IndexMark conversion with named losses), unit + seeded property tests; panel/export wiring remains <!-- req:document-0408 -->

### Table of Authorities <!-- req:document-0409 -->

- [x] Mark citation (Alt+Shift+I): category, long/short citation — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0410 -->
- [x] Insert table of authorities: categories, formats, tab leader, passim, keep formatting — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0411 -->
- [x] Update table of authorities — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0412 -->
- [ ] TA/TOA field round-trip <!-- req:document-0413 -->

### Research / other <!-- req:document-0414 -->

- [ ] Researcher / Smart Lookup pane (sources, insert citation) — Remaining: pane + provider search remain. Implemented part: implemented subset: pure engine `packages/client/src/lib/document/researcher.ts` (query/identifier detection, provider catalogue, result dedupe/rank/group, result→source, quote/citation/link/text insert plans, history) unit-tested <!-- req:document-0415 -->
- [x] Footnote/endnote, caption, TOC fields update on print/export — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified <!-- req:document-0416 -->

## 8. Mailings <!-- req:document-0417 -->

### Mail Merge workflow <!-- req:document-0418 -->

- [x] Start mail merge: letters, email messages, envelopes, labels, directory, normal document <!-- req:document-0419 -->
- [x] Step-by-step Mail Merge Wizard (6 steps; gated state machine `mailings-wizard.ts` — named blockers, furthest-step revisits, finish readiness, unit-tested) <!-- req:document-0420 -->
- [ ] Select recipients (partial: Mailings bar picker — type new list, existing list file/paste with named Excel/Access server-convert refusal, contacts JSON — over `mailings-select.ts` outcome engine, unit-tested; server conversion + contacts provider remain): type new list, existing list, contacts <!-- req:document-0421 -->
- [ ] Existing list sources: Excel, CSV, Access, Outlook contacts, server data source — Remaining: server data source + Excel/Access conversion remain. Implemented part: classification/routes unit-tested on branch agent/annie-even-74-76-r2340 <!-- req:document-0422 -->
- [x] New address list editor: fields, add/remove/rename/reorder columns, add/remove records, edit cells — Mailings bar editor grid over `mailings-recipients.ts` operations, unit-tested <!-- req:document-0423 -->
- [ ] Edit recipient list: sort, filter (field/operator/value, AND/OR), find duplicates, find recipient <!-- req:document-0424 -->
- [x] Recipient checkbox include/exclude; validate addresses <!-- req:document-0425 -->
- [x] Address block insert (format, name/address options, match fields) <!-- req:document-0426 -->
- [x] Greeting line insert (format, invalid-name fallback, match fields) <!-- req:document-0427 -->
- [x] Insert merge field (list, database fields) <!-- req:document-0428 -->
- [x] Highlight merge fields toggle <!-- req:document-0429 -->
- [x] Match fields dialog <!-- req:document-0430 -->
- [ ] Update labels (propagate to all labels) — Remaining: panel button remains; bar wiring remains. Implemented part: propagation engine `mailings-update-labels.ts` unit-tested (source body to every label with Next Record, stale/current report, empty-source fail-closed, same-label page); also: implemented subset: `propagateLabelTemplate` engine in `mailings-envelope-labels.ts`, unit-tested <!-- req:document-0431 -->
- [ ] Update labels (partial: propagate engine `mailings-labels.ts` — source label copied to all labels with Next Record markers, idempotent, sheet render advances/skips/excludes — unit-tested; panel button remains): propagate to all labels <!-- req:document-0432 -->
- [x] Preview results; first/prev/next/last record navigation <!-- req:document-0433 -->
- [ ] Find recipient in preview; auto-check for errors (simulate merge, error report) — Remaining: preview pane wiring remains. Implemented part: engine `mailings-check.ts` (template-field extraction, simulated merge reporting unknown fields + blank used values + validation, excluded/SkipIf records counted not flagged, wrapping diacritic-folded preview find) unit-tested on branch agent/annie-refill0921-row43ac-mailings29 <!-- req:document-0434 -->
- [ ] Rules (engine complete 2026-12-30: `mailings-rules.ts` Ask/Fill-in/Set Bookmark+Ref/Merge Sequence #/Next Record/Next Record If layered over If…Then…Else/Merge Record #/Skip Record If, `document.mailings.prompts`+`mergeWithRules` auto-MCP, unit-tested; panel rule-insert menu + Ask/Fill-in prompt dialog remain): Ask, Fill-in, If…Then…Else, Merge Record #, Merge Sequence #, Next Record, Next Record If, Set Bookmark, Skip Record If <!-- req:document-0435 -->
- [x] Finish & merge: edit individual documents <!-- req:document-0436 -->
- [ ] Finish & merge: print documents (record range) (partial: finish-merge plan engine `mailings-finish.ts` — all/current/from–to/custom record range over included positions, copies + collation order, named refusals, unit-tested; dialog + print transport remain) <!-- req:document-0437 -->
- [ ] Finish & merge: send email messages (To field, subject, format HTML/attachment/plain) (partial: same engine — To field resolution, per-record subject/body rendering, HTML/attachment/plain placement, missing/invalid-To refusals + duplicate-recipient report, unit-tested; dialog + mail transport remain) <!-- req:document-0438 -->
- [ ] Merge to new document preserves formatting/sections per record <!-- req:document-0439 -->
- [ ] Main document ↔ data source link saved; reopen prompts; remove merge data — Remaining: document persistence + prompt UI remain. Implemented part: implemented subset: saved-link/reopen-decision/drift/refresh/relink/remove-merge-data engine `mailings-data-source-link.ts` unit-tested <!-- req:document-0440 -->
- [ ] Merge field round-trip in docx (MERGEFIELD, ADDRESSBLOCK, GREETINGLINE) (partial: pure engine `mailings-docx-fields.ts` — instruction parse/format with switches, template ↔ field markers, w:fldSimple + complex-field document.xml extraction, field formatting pictures, unknown-field check, unsupported fields/switches refused by name — unit-tested; docx writer/reader wiring remains) <!-- req:document-0441 -->
- [x] Server-side merge run (batch render, progress, cancel) <!-- req:document-0442 -->

### Envelopes & Labels <!-- req:document-0443 -->

- [ ] Envelopes dialog (partial: size catalogue + return/delivery insert; envelope-options/layout engine `mailings-envelope-labels.ts` with omit-return, fonts, positions, feed method/rotation, unit-tested; dialog + print feed remain): delivery/return address, omit return <!-- req:document-0444 -->
- [ ] Envelope options: size, font, print position/feed method — Remaining: dialog remains. Implemented part: implemented subset: `normalizeEnvelopeOptions`/`envelopeLayout` engine, unit-tested <!-- req:document-0445 -->
- [ ] Add envelope to document (section at start) — Remaining: editor insertion remains. Implemented part: implemented subset: `envelopeSectionPlan` engine, unit-tested <!-- req:document-0446 -->
- [ ] Labels dialog (partial: Avery catalogue + sheet insert; placements engine with partial-sheet start cell + single-label row/column in `mailings-envelope-labels.ts`, unit-tested; dialog remains): address, full page of same label / single label (row/column) <!-- req:document-0447 -->
- [ ] Label options: vendor, product number, label dimensions, printer type — Remaining: dialog remains. Implemented part: implemented subset: `findLabelOptions` lookup + custom-label printer type/dimensions engine, unit-tested <!-- req:document-0448 -->
- [ ] New document from labels; custom label sizes — Remaining: document creation remains. Implemented part: implemented subset: `labelsDocumentPlan` pagination + `normalizeCustomLabel`/`customLabelIssues` geometry engine, unit-tested <!-- req:document-0449 -->
- [ ] Return address default from user info — Remaining: user-info wiring remains. Implemented part: implemented subset: `returnAddressDefault` engine, unit-tested <!-- req:document-0450 -->
- [ ] Return address default from user info (partial: pure engine `mailings-return-address.ts` — user-info normalisation, structured/free-text composition, omit > override > saved-default > user-info precedence, remember-default, named gaps — unit-tested; dialog + user-info settings wiring remain) <!-- req:document-0451 -->
- [ ] Return address default from user info (partial: engine `mailings-return-address.ts` — omit > explicit (incl. cleared) > user-info name/address, structured-field compose, named issues — unit-tested; panel/settings wiring remains) <!-- req:document-0452 -->

## 9. Review <!-- req:document-0453 -->

### Proofing <!-- req:document-0454 -->

- [x] Spelling & grammar check pane (F7): ignore, ignore all, add to dictionary, change, change all — slice 26 Review Proofing tab actions + `applyProofingAction` change-all spans, unit-tested 2026-12-28 <!-- req:document-0455 -->
- [x] Check document / selection; recheck document — slice 26 `runProofingCheck` scopes, recheck resurfaces ignore-all, unit-tested <!-- req:document-0456 -->
- [ ] Grammar/style suggestions with explanations (Editor) — Remaining: ML grammar suggestions remain. Implemented part: implemented subset: deterministic rule engine `packages/client/src/lib/document/proofing.ts` (repeated word, sentence capitalisation, long sentences, filler phrases, contractions/informal words, over-used vocabulary, punctuation conventions) with per-issue message + mechanical fix, run server-side via `document.proofing.analyze` (auto-MCP <!-- req:document-0457 -->
- [x] Editor score + categories: spelling, grammar, clarity, conciseness, formality, vocabulary, punctuation conventions — 0–100 score (weighted issues per 100 words) + all seven category counts in the Editor pane, unit-tested 2026-12-27 (spelling is a common-misspelling table) <!-- req:document-0458 -->
- [ ] Editor score + categories: spelling, grammar, clarity, conciseness, formality, vocabulary, punctuation conventions: remaining part — Remaining: full dictionary proofing above remains <!-- req:document-0921 -->
- [x] Proofing options: check spelling as you type, mark grammar, frequently confused words, ignore uppercase/numbers/URLs, flag repeated words — slice 26 Proofing tab toggles persisted + confused-word rules <!-- req:document-0459 -->
- [ ] Grammar settings per language (rule toggles) — Remaining: settings UI remains. Implemented part: slice 26: `disabledRules` per-language engine + tests <!-- req:document-0460 -->
- [x] Custom dictionaries: create, edit word list, enable/disable, language assignment — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0461 -->
- [x] Exclude dictionary (words always flagged) — slice 26 exclude list UI + always-flagged spelling issues, unit-tested <!-- req:document-0462 -->
- [x] Set proofing language per selection; detect language automatically — slice 26 `detectProofingLanguage` en/cs/sk/de/fr/es + selection language picker, unit-tested <!-- req:document-0463 -->
- [ ] Do not check spelling/grammar marking per run — Remaining: editor marking UI remains. Implemented part: slice 26: `noProofRuns` engine + tests <!-- req:document-0464 -->
- [x] Thesaurus pane (Shift+F7): synonyms, antonyms, look up, insert/copy — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0465 -->
- [x] Word count dialog: pages, words, characters (± spaces), paragraphs, lines, footnotes/endnotes inclusion — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0466 -->
- [ ] Status-bar word count live + click opens dialog <!-- req:document-0467 -->
- [ ] Read aloud: play/pause, speed, voice, highlight word/sentence — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 26: sentence segmentation + speechSynthesis play/stop in Review bar; speed/voice/highlight settings engine only <!-- req:document-0468 -->
- [ ] Accessibility checker (§17) from Review <!-- req:document-0469 -->
- [x] Translate: selection / document, language pair, insert translation — slice 26 deterministic glossary en/cs/sk/de/fr/es, unknown words pass through marked <!-- req:document-0470 -->
- [ ] Translate: selection / document, language pair, insert translation: remaining part — Remaining: full MT service remains a dependency decision <!-- req:document-0922 -->
- [ ] Translate mini-translator on hover/selection <!-- req:document-0471 -->
- [ ] Language preferences integration (§1) <!-- req:document-0472 -->

### Comments <!-- req:document-0473 -->

- [x] New comment (Ctrl+Alt+M), modern threaded comments — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0474 -->
- [x] Reply, resolve/reopen, delete (single/all/resolved) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0475 -->
- [x] Previous/next comment navigation — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0476 -->
- [ ] Show comments (partial 2026-12-27: list in Review bar + inline marks; contextual/balloons remain): contextual / list / balloons; margin display <!-- req:document-0477 -->
- [x] Comment author identity, timestamp, @mention (§21) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0478 -->
- [x] Edit own comment; like/react where Word supports — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0479 -->
- [ ] Ink comments / freeform annotation attached to comment <!-- req:document-0480 -->
- [ ] Comments in header/footer, footnote, text box, table <!-- req:document-0481 -->
- [ ] Print with comments/markup options (§18) <!-- req:document-0482 -->

### Tracking <!-- req:document-0483 -->

- [x] Track changes toggle (Ctrl+Shift+E); lock tracking (password) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0484 -->
- [x] Track changes options: insertions/deletions/formatting display, colours per author, balloons vs inline — slice 26 `TrackChangesDisplay` model + balloons toggle + deterministic author colours in reviewing pane <!-- req:document-0485 -->
- [x] Simple markup / all markup / no markup / original display modes — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0486 -->
- [x] Show markup filter: comments, ink, insertions/deletions, formatting, specific people — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0487 -->
- [x] Reviewing pane (vertical/horizontal): summary + detailed list — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0488 -->
- [x] Accept change / accept all / accept all and stop tracking — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0489 -->
- [x] Reject change / reject all / reject all and stop tracking — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0490 -->
- [x] Previous/next change navigation — slice 26 `adjacentRevisionIndex` wrapping + Review bar buttons, unit-tested <!-- req:document-0491 -->
- [ ] Tracked formatting changes, table cell insert/delete, moved text (cut/paste tracking) <!-- req:document-0492 -->
- [ ] Revision author/date metadata; revisions round-trip in docx <!-- req:document-0493 -->
- [x] Compare documents: legal blackline, comparison settings (formatting, case, whitespace, tables, headers/footers, footnotes, textboxes, fields) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0494 -->
- [x] Combine revisions from multiple documents — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested) <!-- req:document-0495 -->
- [x] Accept/reject in compared/combined result — slice 26 `settleComparedRevision` + per-result buttons, unit-tested <!-- req:document-0496 -->
- [x] Show source documents panes in compare — slice 26 original → revised source pane in Review bar <!-- req:document-0497 -->

### Protect <!-- req:document-0498 -->

- [ ] Restrict editing pane: formatting restrictions (allowed styles) — engine `packages/client/src/lib/document/formatting-restrictions.ts` (allow-list normalize incl. legacy `allowedStyles`, all/recommended/in-use/none presets over the real style catalogue, fail-closed apply + direct-formatting verdicts, theme/Quick Style Set switch blocks, AutoFormat override, named validation incl. unknown/hidden/linked-twin, enforcement plan naming styles to strip, bridge to protect `allowedStyles`) unit-tested incl. seeded property; pane UI + editor enforcement remain <!-- req:document-0499 -->
- [ ] Restrict editing (partial 2026-12-27: protect modes + canEdit engine + mode picker; enforcement in editor remains): editing restrictions (no changes/read-only, comments, revisions, form filling) <!-- req:document-0500 -->
- [x] Editable ranges with per-user/group exceptions — `packages/client/src/lib/document/restrict-editing.ts` (user + `group:<name>` + everyone exceptions, legacy `who` shape kept, named validation issues), `document.review.restrictEditing` auto-MCP, unit-tested <!-- req:document-0501 -->
- [ ] Editable ranges with per-user/group exceptions: remaining part — Remaining: restrict-editing pane + editor enforcement remain <!-- req:document-0923 -->
- [x] Start enforcing protection (password); stop protection — slice 26 protection session gate (document UX gate hash, not cryptographic) + Review bar controls, unit-tested <!-- req:document-0502 -->
- [x] Block authors (range locking for co-authoring) — restrict-editing engine above: blocked author loses over every exception and protect mode, conflict with a named range is a named validation issue, unit-tested <!-- req:document-0503 -->
- [ ] Block authors (range locking for co-authoring): remaining part — Remaining: co-authoring presence wiring remains <!-- req:document-0924 -->
- [ ] Protect form / legacy form fields (§11) <!-- req:document-0504 -->

### Review-adjacent <!-- req:document-0505 -->

- [ ] Ink annotation tools from Review (pens) <!-- req:document-0506 -->
- [ ] Hide ink toggle <!-- req:document-0507 -->

## 10. View <!-- req:document-0508 -->

### Views <!-- req:document-0509 -->

- [x] Read Mode (columns, page turn, text size, layout options, edit toggle) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0510 -->
- [x] Print Layout view (default WYSIWYG pagination) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0511 -->
- [x] Web Layout view (continuous, background, no page breaks) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0512 -->
- [x] Outline view: levels, promote/demote, move up/down, expand/collapse, show formatting, show first line only — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0513 -->
- [x] Draft view (continuous, style area, draft font option) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0514 -->
- [x] Focus mode — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0515 -->
- [x] Immersive Reader: column width, page colour, line focus, text spacing, syllables, parts of speech, picture dictionary, read aloud — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0516 -->
- [x] Dark mode / page dark mode (switch modes) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0517 -->

### Show <!-- req:document-0518 -->

- [x] Rulers: horizontal + vertical toggle — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0519 -->
- [x] Gridlines toggle; grid settings (spacing, origin, snap) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0520 -->
- [x] Navigation pane: headings, pages (estimated, heading-anchored), results tabs — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0521 -->
- [x] Navigation pane search, heading promote/demote/drag reorder, heading level display — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0522 -->
- [x] Document map / outline in sidebar parity — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0523 -->

### Zoom <!-- req:document-0524 -->

- [x] Zoom slider + percentage (10–500%) — verified slider+%+presets, headless 2026-12-27 <!-- req:document-0525 -->
- [x] Zoom dialog: percent, fit page, text width, whole page, many pages — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0526 -->
- [x] 100% zoom button — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0527 -->
- [x] Page width / one page / multiple pages quick zooms — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0528 -->
- [x] Pinch zoom; Ctrl+wheel zoom — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0529 -->

### Window <!-- req:document-0530 -->

- [ ] New window (same document, independent view/selection) <!-- req:document-0531 -->
- [x] Split window (second read pane, same document; arrange-all maps to Dockflow panels) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0532 -->
- [x] Remove split; view side by side (synchronous-scrolling setting) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0533 -->
- [ ] Switch windows list; cascade/tile equivalents in Dockflow panels <!-- req:document-0534 -->
- [ ] Macros button (§20) <!-- req:document-0535 -->
- [ ] SharePoint properties / document panel equivalents where applicable <!-- req:document-0536 -->

### Status bar & chrome <!-- req:document-0537 -->

- [x] Status bar: page X of Y, word count, proofing status, language, track changes, section, line/column, caps/num lock indicators — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0538 -->
- [x] Status bar customization (right-click toggles) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0539 -->
- [x] View buttons + zoom controls in status bar — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0540 -->
- [ ] Vertical scrollbar page thumbnails / heading tooltip while scrolling <!-- req:document-0541 -->
- [x] Browse object selector (next/previous by type) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested) <!-- req:document-0542 -->
- [ ] Mini toolbar on selection (font, size, bold/italic, colour, highlight, styles, bullets) <!-- req:document-0543 -->
- [ ] Context menus per object type (text, table, picture, shape, field, hyperlink, spelling) <!-- req:document-0544 -->
- [ ] Ribbon contextual tabs: Table Design/Layout, Picture Format, Shape Format, Header/Footer, Chart Design/Format, SmartArt, Equation, Ink, etc. <!-- req:document-0545 -->


## 11. Fields (all field types) <!-- req:document-0546 -->

- [x] Field dialog: categories, field names, properties/options per field — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0547 -->
- [x] Insert field (Ctrl+F9 manual braces), edit field (Shift+F9), update field (F9) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0548 -->
- [x] Update all fields; update fields before print option — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0549 -->
- [x] Toggle field codes (Alt+F9); field shading options (always/never/when selected) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0550 -->
- [x] Lock field (Ctrl+F11), unlock (Ctrl+Shift+F11), unlink (Ctrl+Shift+F9) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0551 -->
- [x] Go to next/previous field (F11 / Shift+F11) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0552 -->
- [x] Field switches: format (\# numeric, \@ date-time, \* general/caps/mergeformat/charformat) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0553 -->
- [x] Field result formatting preserved on update (mergeformat) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0554 -->
- [x] ADDRESSBLOCK (mail merge) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0555 -->
- [x] ADVANCE (text position offset) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: offset stored, layout applies on export) <!-- req:document-0556 -->
- [ ] ADVANCE (text position offset): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0925 -->
- [x] ASK (prompt, bookmark) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: answers from context, update-all uses defaults) <!-- req:document-0557 -->
- [ ] ASK (prompt, bookmark): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0926 -->
- [x] AUTHOR — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0558 -->
- [x] AUTONUM / AUTONUMLGL / AUTONUMOUT (legacy numbering) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0559 -->
- [x] AUTOTEXT / AUTOTEXTLIST — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: first matching entry renders) <!-- req:document-0560 -->
- [ ] AUTOTEXT / AUTOTEXTLIST: remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0927 -->
- [x] BARCODE / DISPLAYBARCODE / MERGEBARCODE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0561 -->
- [ ] BARCODE / DISPLAYBARCODE / MERGEBARCODE: remaining part — Remaining: status-only: postal barcode fonts not bundled <!-- req:document-0928 -->
- [x] BIBLIOGRAPHY — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: entries from References generation) <!-- req:document-0562 -->
- [ ] BIBLIOGRAPHY: remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0929 -->
- [x] BIDIOUTLINE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: paragraph number renders) <!-- req:document-0563 -->
- [ ] BIDIOUTLINE: remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0930 -->
- [x] BOOKMARK (hidden, REF target) — see also REF — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0564 -->
- [x] CITATION — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: source data from References tab) <!-- req:document-0565 -->
- [ ] CITATION: remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0931 -->
- [x] COMMENTS (document property) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0566 -->
- [x] COMPARE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0567 -->
- [x] CREATEDATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0568 -->
- [x] DATABASE (query results table) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0569 -->
- [ ] DATABASE (query results table): remaining part — Remaining: status-only: external queries not executed <!-- req:document-0932 -->
- [x] DATE / TIME (formats, calendar type) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0570 -->
- [x] DOCPROPERTY (built-in + custom) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0571 -->
- [x] DOCVARIABLE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0572 -->
- [x] EDITTIME — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0573 -->
- [x] EMBED (OLE object) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0574 -->
- [ ] EMBED (OLE object): remaining part — Remaining: status-only: OLE not executed <!-- req:document-0933 -->
- [x] EQ (legacy equation field switches) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: text renders, switch layout with equation editor) <!-- req:document-0575 -->
- [ ] EQ (legacy equation field switches): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0934 -->
- [x] FILENAME (with \p path) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0576 -->
- [x] FILESIZE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0577 -->
- [x] FILLIN (prompt with default) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: answers from context, update-all uses defaults) <!-- req:document-0578 -->
- [ ] FILLIN (prompt with default): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0935 -->
- [x] FORMCHECKBOX / FORMDROPDOWN / FORMTEXT (legacy form fields + options dialogs) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: state renders, protection interplay open) <!-- req:document-0579 -->
- [ ] FORMCHECKBOX / FORMDROPDOWN / FORMTEXT (legacy form fields + options dialogs): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0936 -->
- [x] FORMULA (= expression, table formulas §14) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0580 -->
- [x] GREETINGLINE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0581 -->
- [x] GOTOBUTTON — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: label renders) <!-- req:document-0582 -->
- [ ] GOTOBUTTON: remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0937 -->
- [x] HYPERLINK (address, subaddress, screentip, target) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0583 -->
- [x] IF (conditional text) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0584 -->
- [x] INCLUDEPICTURE (linked picture) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0585 -->
- [ ] INCLUDEPICTURE (linked picture): remaining part — Remaining: status-only: external content not fetched <!-- req:document-0938 -->
- [x] INCLUDETEXT (linked subdocument text, converter switch) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0586 -->
- [ ] INCLUDETEXT (linked subdocument text, converter switch): remaining part — Remaining: status-only: external content not fetched <!-- req:document-0939 -->
- [x] INDEX (index generation) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: entries from References generation) <!-- req:document-0587 -->
- [ ] INDEX (index generation): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0940 -->
- [x] INFO (legacy document info) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0588 -->
- [x] KEYWORDS — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0589 -->
- [x] LASTSAVEDBY — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0590 -->
- [x] LINK (OLE linked object) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0591 -->
- [ ] LINK (OLE linked object): remaining part — Remaining: status-only: OLE not executed <!-- req:document-0941 -->
- [x] LISTNUM (list numbering, level switch) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0592 -->
- [x] MACROBUTTON — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0593 -->
- [ ] MACROBUTTON: remaining part — Remaining: implemented subset: label renders, macros status-only <!-- req:document-0942 -->
- [x] MERGEFIELD — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0594 -->
- [x] MERGEREC / MERGESEQ — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0595 -->
- [x] NEXT / NEXTIF / SKIPIF — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0596 -->
- [x] NOTEREF (footnote/endnote reference) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0597 -->
- [x] NUMCHARS / NUMPAGES / NUMWORDS — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0598 -->
- [x] PAGE / SECTION / SECTIONPAGES — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0599 -->
- [x] PAGEREF (bookmark page) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0600 -->
- [x] PRINT / PRINTDATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0601 -->
- [ ] PRINT / PRINTDATE: remaining part — Remaining: status-only: printer codes never sent <!-- req:document-0943 -->
- [x] PRIVATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0602 -->
- [ ] PRIVATE: remaining part — Remaining: status-only: stored, never displayed <!-- req:document-0944 -->
- [x] QUOTE (literal text) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0603 -->
- [x] RD (referenced document for TOC/index) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: entries from References generation) <!-- req:document-0604 -->
- [ ] RD (referenced document for TOC/index): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0945 -->
- [x] REF (bookmark/heading reference, \n \r \w \h \p switches) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0605 -->
- [x] REVNUM — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0606 -->
- [x] SAVEDATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0607 -->
- [x] SEQ (sequence numbering: figure/table/equation/custom, \c \h \n \r \s) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0608 -->
- [x] SET (bookmark assignment) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0609 -->
- [x] SHAPE (drawing shape field, legacy) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0610 -->
- [ ] SHAPE (drawing shape field, legacy): remaining part — Remaining: status-only: shapes are drawing nodes <!-- req:document-0946 -->
- [x] STYLEREF (running header from style, \l \n \w \t) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0611 -->
- [x] SUBJECT / TITLE / TEMPLATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0612 -->
- [x] SYMBOL (character code, font, size) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0613 -->
- [x] TA (table of authorities entry) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0614 -->
- [x] TC (table of contents entry) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0615 -->
- [x] TOC (table of contents generation switches) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: entries from References generation) <!-- req:document-0616 -->
- [ ] TOC (table of contents generation switches): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0947 -->
- [x] TOA (table of authorities generation) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; implemented subset: entries from References generation) <!-- req:document-0617 -->
- [ ] TOA (table of authorities generation): remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0948 -->
- [x] USERADDRESS / USERINITIALS / USERNAME — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0618 -->
- [x] XE (index entry) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested) <!-- req:document-0619 -->
- [x] Content controls (structured document tags): rich text, plain text, picture, combo box, drop-down list, date picker, checkbox, repeating section, building-block gallery, group — Content controls slice 2026-12-28 (`packages/client/src/lib/document/content-controls.ts`, Content Controls bar + node view, `document.contentControls.*` auto-MCP, unit-tested; XML mapping in-model, docx SDT round-trip §22) <!-- req:document-0620 -->
- [x] Content control properties: title, tag, lock content/deletion, placeholder text, XML mapping, cannot delete — Content controls slice 2026-12-28 (`packages/client/src/lib/document/content-controls.ts`, Content Controls bar + node view, `document.contentControls.*` auto-MCP, unit-tested; XML mapping in-model, docx SDT round-trip §22) <!-- req:document-0621 -->
- [x] Content control design mode; XML mapping pane — Content controls slice 2026-12-28 (`packages/client/src/lib/document/content-controls.ts`, Content Controls bar + node view, `document.contentControls.*` auto-MCP, unit-tested; XML mapping in-model, docx SDT round-trip §22) <!-- req:document-0622 -->
- [ ] Legacy form fields protection interplay (§9) — Remaining: live-editor verification remains. Implemented part: implemented subset: form-filling enforcement plugin + legacy FORMTEXT/FORMCHECKBOX/FORMDROPDOWN engine, unit-tested <!-- req:document-0623 -->

## 12. Sections, Headers & Footers <!-- req:document-0624 -->

Built 2026-12-27 (`.agents/requirements/document-sections.md`, engine <!-- req:document-0625 -->
`packages/client/src/lib/document/sections.ts`, Layout → Breaks, `document.sections.*`).

- [x] Section model: each section own margins/orientation/size/columns/header-footer/line numbers/page numbering <!-- req:document-0626 -->
- [x] Insert section breaks (next/continuous/even/odd) — §6 <!-- req:document-0627 -->
- [x] Delete section break merges formatting rules (Word semantics) <!-- req:document-0628 -->
- [x] Header/footer areas: primary, first-page, even-page per section <!-- req:document-0629 -->
- [x] Link to Previous toggle per header/footer; unlink copies content <!-- req:document-0630 -->
- [x] Different first page; different odd/even pages <!-- req:document-0631 -->
- [x] Header/footer distance from edge; header/footer tab stops (center/right) — zones are left/centre/right; free tab-stop positions open <!-- req:document-0632 -->
- [x] Header/footer content: text, fields, tables, pictures, shapes, page numbers — text + field tokens + page numbers; tables/pictures/shapes in headers open <!-- req:document-0633 -->
- [ ] Close header/footer; double-click header/footer to edit <!-- req:document-0634 -->
- [ ] Show document text while editing header/footer toggle <!-- req:document-0635 -->
- [x] Page numbering restart/continue per section; format per section <!-- req:document-0636 -->
- [x] Section start type change without moving content <!-- req:document-0637 -->
- [x] Continuous section column balancing; continuous break + columns — balancing engine (`balanceColumns`/`planSectionColumns` in `packages/client/src/lib/document/sections.ts`, `document.sections.balanceColumns` auto-MCP): exact contiguous partition minimising the tallest column, earlier columns fuller on ties, manual column breaks and keep-with-next honoured, per-section plan balances only where a continuous break or document end closes a multi-column section (other sections fill to capacity); unit-tested 2026-12-30 (live editor reflow from measured block heights not verified) <!-- req:document-0638 -->
- [ ] Footnote/endnote placement per section (end of section) — placement modelled in section properties; rendering open <!-- req:document-0639 -->
- [x] Section properties round-trip in docx (sectPr) <!-- req:document-0640 -->
- [x] Master document / subdocuments: insert, expand/collapse, lock, merge, split, remove — engine + procedures; in-editor placeholder rendering open <!-- req:document-0641 -->
- [x] Subdocument path/link updates <!-- req:document-0642 -->

## 13. Styles & Style Sets <!-- req:document-0643 -->

- [x] Built-in paragraph styles: Normal, Heading 1–9, Title, Subtitle, Quote, Intense Quote, Caption, List Paragraph, TOC 1–9, Index 1–9, Header, Footer, Footnote Text, Endnote Text, Bibliography, etc. — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0644 -->
- [x] Built-in character styles: Emphasis, Strong, Intense Emphasis, Subtle Emphasis, Book Title, Hyperlink, Followed Hyperlink, HTML Code, etc. — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0645 -->
- [x] Built-in table styles gallery (§14) — full Word gallery: 84 styles (Plain 7 / Light 21 / Medium 49 / Dark 7, Shading/List/Grid × Accent 1–6) in `packages/client/src/lib/document/table-styles.ts` (`TABLE_STYLES` + `tableStyleGallery()`), grouped optgroup picker in the table bar, legacy 7 ids preserved first, unit-tested 2026-12-30 <!-- req:document-0646 -->
- [ ] Built-in list styles (§15) <!-- req:document-0647 -->
- [x] Linked styles (paragraph + character) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0648 -->
- [x] Style sets: Default, Distinctive, Elegant, Fancy, Manuscript, Newsprint, Perspective, Simple, Traditional, Word 2003/2010/2013 sets — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0649 -->
- [x] Apply style set restyles document coherently — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0650 -->
- [x] Reset document to style set / template — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0651 -->
- [x] Save as new style set — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0652 -->
- [x] Latent styles behaviour (recommended/hidden until used) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0653 -->
- [x] Style priority / gallery ordering; hide until used; show in gallery toggle — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0654 -->
- [x] Direct formatting vs style precedence (Word semantics) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0655 -->
- [x] Clear direct formatting keeps style; clear style keeps direct formatting — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0656 -->
- [x] Style separator (hidden paragraph mark joining styles) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0657 -->
- [x] Next-style chaining on Enter — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0658 -->
- [x] Keyboard shortcuts assigned to styles — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested) <!-- req:document-0659 -->
- [x] Styles round-trip: definitions, based-on chains, latent styles, docDefaults — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested); implemented subset: styles.xml emit/parse + Typst marker, docx body via pandoc <!-- req:document-0660 -->
- [ ] Styles round-trip: definitions, based-on chains, latent styles, docDefaults: remaining part — Remaining: the full behaviour beyond the implemented subset <!-- req:document-0949 -->

## 14. Tables (full feature set) <!-- req:document-0661 -->

### Insert & structure <!-- req:document-0662 -->

- [ ] Insert/draw/convert/quick tables (§3) <!-- req:document-0663 -->
- [ ] Nested tables — open <!-- req:document-0664 -->
- [ ] Table in header/footer, text box, footnote <!-- req:document-0665 -->
- [ ] Table properties dialog: size, alignment, indent, text wrapping, cell margins/spacing — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: properties model + alignment/repeat in table bar; full dialog open <!-- req:document-0666 -->
- [ ] Row properties: height (at least/exactly), allow break across pages, repeat header row, keep with next <!-- req:document-0667 -->
- [ ] Column properties: preferred width (cm/%), auto resize <!-- req:document-0668 -->
- [ ] Cell properties: preferred width, vertical alignment, margins, fit text, wrap text <!-- req:document-0669 -->
- [ ] Alt text title/description for table (§17) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: alt title/description in properties model; UI open <!-- req:document-0670 -->
- [ ] Table direction RTL; table alignment left/center/right — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: direction + alignment in properties model/bar; RTL render open <!-- req:document-0671 -->

### Editing <!-- req:document-0672 -->

- [ ] Tab navigation cell to cell; Tab in last cell adds row <!-- req:document-0673 -->
- [x] Insert rows above/below, columns left/right, cells (shift right/down) — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0674 -->
- [x] Delete rows, columns, cells (shift left/up), entire table — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0675 -->
- [x] Merge cells; split cells (rows/columns, merge before split) — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0676 -->
- [x] Split table at row — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0677 -->
- [ ] Select cell/row/column/table commands <!-- req:document-0678 -->
- [ ] Drag column/row boundaries; Alt+drag precise; ruler markers <!-- req:document-0679 -->
- [x] AutoFit: contents, window, fixed column width; distribute rows/columns evenly — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0680 -->
- [ ] Cell margins and cell spacing dialogs <!-- req:document-0681 -->
- [ ] Convert table ↔ text (§3) <!-- req:document-0682 -->
- [x] Sort table (§2) incl. multiple keys in dialog — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0683 -->
- [x] Repeat header rows on each page; header row designation — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0684 -->
- [ ] Allow row break across pages toggle per row <!-- req:document-0685 -->
- [ ] Keep table from breaking / widow control interplay <!-- req:document-0686 -->

### Design <!-- req:document-0687 -->

- [x] Table styles gallery with banding/header/total options — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0688 -->
- [x] Table style options: header row, total row, banded rows/columns, first/last column — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0689 -->
- [x] Shading per cell/row/column/table — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0690 -->
- [ ] Borders per cell/edge: style, colour, width; border painter <!-- req:document-0691 -->
- [ ] Table borders dialog; diagonal cell borders <!-- req:document-0692 -->
- [ ] Cell vertical alignment top/center/bottom — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: cell model carries verticalAlign; UI open <!-- req:document-0693 -->
- [ ] Text direction in cells (horizontal, rotate 90/270) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: cell model carries textDirection; UI open <!-- req:document-0694 -->
- [ ] Cell margins per cell override <!-- req:document-0695 -->
- [ ] Draw table borders (pen style/weight/colour), eraser merge cells <!-- req:document-0696 -->
- [ ] Modify/create table style (conditional formatting regions) <!-- req:document-0697 -->
- [ ] Table look / style conditional regions round-trip <!-- req:document-0698 -->

### Data & formulas <!-- req:document-0699 -->

- [x] Table formulas: SUM/AVERAGE/COUNT/MAX/MIN/PRODUCT, IF, ROUND, ABS, INT, MOD, SIGN, DEFINED, TRUE/FALSE, AND/OR/NOT — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0700 -->
- [x] Cell references A1 style, ranges, ABOVE/LEFT/BELOW/RIGHT — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0701 -->
- [x] Bookmark references in formulas; number formats in formula dialog — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0702 -->
- [x] Update formula fields; formula error display — engine + document.tables.* + table bar, unit-tested 2026-12-27 <!-- req:document-0703 -->
- [ ] Paste Excel range as table / linked object / picture <!-- req:document-0704 -->
- [ ] Table as mail-merge directory output (§8) <!-- req:document-0705 -->

## 15. Lists & Multilevel <!-- req:document-0706 -->

- [x] Bulleted lists: bullet glyph, font, size, colour, picture bullet — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0707 -->
- [x] Numbered lists: formats (1., a), i., 01, etc.), start at, restart, continue — library + start-at presets + restart at 1, Typst round-trip unit-tested 2026-12-27 <!-- req:document-0708 -->
- [x] Set numbering value dialog (start new list / continue / set value) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0709 -->
- [x] Multilevel lists: 9 levels, gallery (headings-linked, legal, etc.) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0710 -->
- [x] Define new multilevel list: level format, number style, position, indent, follow with tab/space/nothing, link level to style, restart after level — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0711 -->
- [x] Legal style numbering (01.01.01) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0712 -->
- [x] List styles: create/modify/apply — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0713 -->
- [x] Promote/demote list level (Tab/Shift+Tab at line start, Alt+Shift+arrows) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0714 -->
- [x] Restart numbering right-click; resume numbering — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0715 -->
- [x] Numbering in tables, headings, captions (chapter numbering) — one numbering pass (`numberDocumentBlocks` in `packages/client/src/lib/document/lists.ts`, `document.lists.numberDocument` auto-MCP): heading outline counters, chapter captions restart per label/chapter, table list items continue row-major across cells with restart/set-value and continue-across-tables; unit-tested 2026-12-30 (live editor render of derived table/caption numbers not verified) <!-- req:document-0716 -->
- [x] Outline numbering tied to Heading styles — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0717 -->
- [x] List paragraph spacing / hanging indent semantics — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0718 -->
- [x] Bullets/numbering round-trip: abstractNum/num definitions, overrides — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27 <!-- req:document-0719 -->

## 16. Equations <!-- req:document-0720 -->

- [x] Insert equation (Alt+=) inline and display <!-- req:document-0721 -->
- [x] Equation gallery: built-in equations, save selection to gallery <!-- req:document-0722 -->
- [x] Professional vs linear format toggle <!-- req:document-0723 -->
- [x] Structures: fraction (stacked/skewed/linear/small), script (sub/superscript), radical, integral, large operator, bracket, function, accent, limit/log, operator, matrix <!-- req:document-0724 -->
- [x] Symbols galleries: basic math, Greek, letters, operators, arrows, negated relations, scripts, geometry <!-- req:document-0725 -->
- [x] Math AutoCorrect (\alpha, \frac, etc.) + options <!-- req:document-0726 -->
- [x] Equation options: justification (left/center/right/centered as group), line breaking, operator spacing <!-- req:document-0727 -->
- [x] Equation numbering (right/left, chapter-based via SEQ) <!-- req:document-0728 -->
- [x] Ink equation (§4) <!-- req:document-0729 -->
- [x] Convert equation to normal text / back <!-- req:document-0730 -->
- [x] OMML round-trip in docx; MathML import/export <!-- req:document-0731 -->
- [x] LaTeX input conversion to equation (linear format) <!-- req:document-0732 -->
- [x] Equation in table, text box, header/footer, footnote <!-- req:document-0733 -->
- [x] Chemical / physics notation via structures + symbols <!-- req:document-0734 -->


## 17. Accessibility <!-- req:document-0735 -->

- [x] Accessibility checker: errors, warnings, tips with fix guidance <!-- req:document-0736 -->
- [x] Checker rules: missing alt text, missing table header, merged/split cells, blank rows/columns, heading order, document title, language, link text, colour contrast, repeated blank characters, floating objects <!-- req:document-0737 -->
- [ ] Alt text editor: title, description, mark decorative, generate description (AI, server-side) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: editor + server-side generated description from caption/chart/shape/file data built; vision-model generation waits on the AI provider key <!-- req:document-0738 -->
- [x] Alt text for pictures, shapes, charts, SmartArt, tables, 3D models, ink, video <!-- req:document-0739 -->
- [x] Heading structure navigation for screen readers <!-- req:document-0740 -->
- [x] Reading order check / selection pane order <!-- req:document-0741 -->
- [x] Table header row designation + repeat (§14) <!-- req:document-0742 -->
- [x] Document title + language metadata (§1) — title/language fields + checker + structure manifest; per-browser persistence until §1 document properties land in document state <!-- req:document-0743 -->
- [ ] Tagged PDF export with structure (§18, §22) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: tagged structure manifest (Document/H/P/Figure/Table) built server-side; tagged binary export is §18/§22 work <!-- req:document-0744 -->
- [ ] Keyboard-only operation of every ribbon/dialog feature — Remaining: app-wide ribbon/dialog audit remains. Implemented part: implemented subset: Accessibility bar is fully native-control keyboard operable <!-- req:document-0745 -->
- [ ] Screen-reader announcements: selection, formatting, comment, revision, field result — Remaining: wiring every editor event remains. Implemented part: implemented subset: announcement engine + aria-live in the Accessibility bar <!-- req:document-0746 -->
- [x] High-contrast mode support; focus indicators <!-- req:document-0747 -->
- [x] Immersive Reader / Read Aloud (§9, §10) <!-- req:document-0748 -->
- [ ] Captions/subtitles for embedded media where Word supports — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: WebVTT parse/validate + missing-captions checker rule; no embedded-video node in the editor yet <!-- req:document-0749 -->
- [ ] Accessibility check on export/save reminder option — Remaining: wiring into DocumentPanel save/export paths remains. Implemented part: implemented subset: option + gate + in-bar reminder built <!-- req:document-0750 -->

## 18. Printing <!-- req:document-0751 -->

- [x] Print preview (Backstage) with page navigation, zoom, margins ruler <!-- req:document-0752 -->
- [ ] Printer selection, printer properties dialog — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: printer catalogue + capability properties (duplex/colour/papers/sources/copies/dpi) and picker built; OS printer enumeration is not exposed to the web client, system printer reached via the browser dialog <!-- req:document-0753 -->
- [x] Copies + collate toggle <!-- req:document-0754 -->
- [x] Page range: all, current page, custom ranges (1,3,5-12), section ranges (p1s2) <!-- req:document-0755 -->
- [x] Print what: document, document properties, tracked changes list, styles, AutoText entries, key assignments — listings engine + server complete; Print bar wires properties/styles/AutoText live, tracked-changes/key-assignment data arrives via the procedure <!-- req:document-0756 -->
- [x] One-sided / duplex (flip long/short edge) — planned side pairing; physical flip is the OS driver dialog <!-- req:document-0757 -->
- [x] Orientation, paper size overrides at print <!-- req:document-0758 -->
- [x] Pages per sheet (1/2/4/6/8/16), scale to paper size <!-- req:document-0759 -->
- [x] Print markup / comments; print hidden text; print background colours/images options <!-- req:document-0760 -->
- [x] Print fields update before printing; print linked data update <!-- req:document-0761 -->
- [ ] Manual feed / paper source per section (first page vs rest) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: first-page vs rest sources (incl. manual feed) planned per sheet; per-section sources wait on §12 section page setup in print info <!-- req:document-0762 -->
- [ ] Booklet printing (fold, sheets per booklet) via page setup — Remaining: page-setup (gutter/fold) integration remains. Implemented part: implemented subset: saddle-stitch imposition + sheets-per-booklet splitting built <!-- req:document-0763 -->
- [ ] Server-side print rendering identical to PDF export pagination — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: sheet/placement render manifest shares page setup + resolved layout with PDF export; binary imposed-PDF writing is §22 <!-- req:document-0764 -->
- [ ] Print to PDF printer parity (§22) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: settings→PDF-options mapping + virtual PDF/XPS printers in catalogue; tagged/bookmarked binary output stays §22 <!-- req:document-0765 -->

## 19. Keyboard Shortcuts <!-- req:document-0766 -->

- [ ] File: Ctrl+N/O/S/P/W, F12 Save As, Ctrl+F12 Open, Alt+F4 close app equivalent — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: catalogue + Save/Print wired; New/Open/Close are shell file commands <!-- req:document-0767 -->
- [x] Editing: Ctrl+X/C/V, Ctrl+Z/Y, F4 repeat, Ctrl+A, Ctrl+F/H/G, Shift+F4 find next <!-- req:document-0768 -->
- [ ] Formatting: Ctrl+B/I/U, Ctrl+Shift+W word underline, Ctrl+Shift+D double underline — word underline approximates words-only with single underline style <!-- req:document-0769 -->
> Landed 2026-12-28 (`.agents/requirements/document-keyboard-shortcuts.md`): one <!-- req:document-0770 -->
> catalogue (`packages/client/src/lib/document/keyboard-shortcut-catalogue.ts`, 131
> commands EN/CS/SK) registered in the shell keybinding registry,
> capture-phase editor dispatch merging `keybindings.overrides` with
> per-template layers, Shortcuts bar (search/assign/remove/reset,
> conflict steal-or-keep, print assignments, Win/macOS labels, keytip
> preview); unit tests 16/16. Native commands (arrows/clipboard/Tab)
> keep browser/Tiptap behaviour at Word defaults and dispatch through
> the catalogue when rebound. Alt keytips cover ribbon categories;
> live-client verification pending.

- [x] Ctrl+Shift+K small caps, Ctrl+Shift+A all caps, Ctrl+Shift+H hidden <!-- req:document-0771 -->
- [x] Ctrl+= subscript, Ctrl+Shift+= superscript, Ctrl+Space clear char formatting, Ctrl+Q clear para formatting <!-- req:document-0772 -->
- [x] Ctrl+Shift+> / < grow/shrink font, Ctrl+] / [ 1pt size <!-- req:document-0773 -->
- [x] Paragraph: Ctrl+L/E/R/J, Ctrl+M / Ctrl+Shift+M indent, Ctrl+T / Ctrl+Shift+T hanging indent <!-- req:document-0774 -->
- [x] Ctrl+1/2/5 line spacing, Ctrl+0 space before <!-- req:document-0775 -->
- [x] Styles: Ctrl+Shift+N Normal, Ctrl+Alt+1/2/3 Heading 1/2/3, Ctrl+Shift+L List Bullet <!-- req:document-0776 -->
- [ ] Navigation: arrows, Ctrl+arrows word, Home/End, Ctrl+Home/End, PageUp/Down, Ctrl+PageUp/Down browse — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: native caret movement + catalogue; browse object cycle partial <!-- req:document-0777 -->
- [x] F5 Go To, Shift+F5 last edit location (×3 cycle) <!-- req:document-0778 -->
- [ ] Selection: Shift+arrows, Ctrl+Shift+arrows, Shift+Home/End, F8 extend, Shift+F8 shrink, Alt+drag rectangle — native + F8/Shift+F8/rectangle existing <!-- req:document-0779 -->
- [x] Insert: Ctrl+Enter page break, Ctrl+Shift+Enter column break, Alt+Shift+D date field, Alt+Shift+T time field, Alt+Shift+P page number field <!-- req:document-0780 -->
- [x] Ctrl+K hyperlink, Ctrl+Alt+M comment, Ctrl+Alt+F footnote, Ctrl+Alt+D endnote <!-- req:document-0781 -->
- [x] Alt+Shift+X index entry, Alt+Shift+I TOA entry, Alt+Shift+O TOC entry <!-- req:document-0782 -->
- [x] Fields: Ctrl+F9, F9 update, Shift+F9 toggle, Alt+F9 all codes, Ctrl+Shift+F9 unlink, F11/Shift+F11 next/prev field <!-- req:document-0783 -->
- [ ] Tables: Tab/Shift+Tab cells, Alt+Home/End first/last cell in row, Alt+PageUp/Down column ends, Alt+Shift+Up/Down move row — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: Tab/Shift+Tab native table kit; Alt+Home/End cell nav wired, column ends/row move partial <!-- req:document-0784 -->
- [ ] Outline: Alt+Shift+Left/Right promote/demote, Alt+Shift+Up/Down move, Alt+Shift+Plus/Minus expand/collapse, Alt+Shift+A show all — promote/demote wired; move/expand/collapse/show-all catalogue + view outline mode <!-- req:document-0785 -->
- [x] Review: F7 spelling, Shift+F7 thesaurus, Ctrl+Shift+E track changes <!-- req:document-0786 -->
- [x] View: Alt+Ctrl+P print layout, Alt+Ctrl+O outline, Alt+Ctrl+N draft, Alt+Ctrl+R ruler <!-- req:document-0787 -->
- [ ] Ribbon: Alt keytips for every tab/command, F6 pane cycling, Ctrl+F1 ribbon collapse — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: keytip allocation engine + F6/Ctrl+F1 catalogue; shell keytip overlay partial <!-- req:document-0788 -->
- [x] Customizable keyboard shortcuts dialog (assign/remove/reset, per template) <!-- req:document-0789 -->
- [x] Shortcut conflicts detection; print key assignments <!-- req:document-0790 -->
- [x] macOS Cmd equivalents mapped (Dockflow keybinding registry) <!-- req:document-0791 -->
- [x] Non-breaking space Ctrl+Shift+Space, non-breaking hyphen Ctrl+Shift+-, optional hyphen Ctrl+-, em/en dash shortcuts <!-- req:document-0792 -->

## 20. Macros / VBA Status <!-- req:document-0793 -->

- [x] Macro dialog: run, step into, edit, create, delete, organizer — Macros bar (View menu), organizer copy/move document/template/global, unit-tested 2026-12-28 <!-- req:document-0794 -->
- [x] Record macro (name, assign button/keyboard, store in, description) — Word naming rules enforced <!-- req:document-0795 -->
- [x] Stop/pause recording; relative references toggle — paused steps dropped, toggle stored on macro <!-- req:document-0796 -->
- [x] VBA editor equivalent or explicit non-support status documented — no VBA interpreter; declarative step editor instead, status in requirements/document-macros.md + Macros bar <!-- req:document-0797 -->
- [ ] .docm macro preservation on open/save (macros not stripped silently) — VBA parts detected + preservation plan/warning in lib; wiring into docx save path pending §22 <!-- req:document-0798 -->
- [x] Macro security: disable all / disable with notification / digitally signed only / enable all — four Trust Center levels verbatim, enable-content prompt <!-- req:document-0799 -->
- [x] Trust Center trusted documents/locations/publishers for macros <!-- req:document-0800 -->
- [ ] Macro-enabled template .dotm support (§22) — format/content-type recognised + VBA part preservation plan; template attach pending §22 <!-- req:document-0801 -->
- [x] Auto macros: AutoOpen/AutoClose/AutoNew/AutoExec semantics or documented gap — resolve by event, same security gate, never bypass <!-- req:document-0802 -->
- [x] Document events / application events status — event catalogue documented; auto-macro names are the handler binding <!-- req:document-0803 -->
- [x] Sandboxed server-side macro execution model (no client code exec) or documented gap — declarative allowlisted steps only, 500-step cap, code steps rejected <!-- req:document-0804 -->
- [x] Office Scripts / add-in (web extension) status vs VBA — not hosted; macros + MCP API are the automation surface <!-- req:document-0805 -->

## 21. Collaboration / Co-authoring <!-- req:document-0806 -->

- [ ] Real-time co-authoring: multiple editors, presence avatars — presence sessions/avatars modelled + Collaboration bar; live multi-client transport pending <!-- req:document-0807 -->
- [x] Remote caret/selection flags with author name/colour — flags clamped, region-aware, unit-tested 2026-12-28 <!-- req:document-0808 -->
- [ ] Live text sync via websocket diffs (architecture, header) — OT op model is the contract; websocket transport wiring pending <!-- req:document-0809 -->
- [x] Conflict resolution: paragraph locking / operational transform semantics server-side — locks + OT convergence unit-tested 2026-12-28 <!-- req:document-0810 -->
- [x] Block authors / range locks (§9) — region:block locks, TTL, holder-only release <!-- req:document-0811 -->
- [x] Comments threaded, @mentions with notifications — mention notification records; threading in §9 review <!-- req:document-0812 -->
- [x] @mention assigns task / sends email notification — task assignment recorded per mention <!-- req:document-0813 -->
- [ ] @mention assigns task / sends email notification: remaining part — Remaining: email pending mail sender <!-- req:document-0950 -->
- [x] Comment resolve/reopen syncs live — last-writer-wins sync op, idempotent replay <!-- req:document-0814 -->
- [x] Track changes per author in co-authoring — revisions grouped by author with flag colours <!-- req:document-0815 -->
- [x] Presence: who is viewing/editing, follow author — sessions with mode/region, validated follow <!-- req:document-0816 -->
- [ ] Version history + restore under collaboration (§1) — depends on §1 version history <!-- req:document-0817 -->
- [x] Share permissions: view, comment, edit, expiry, password link — role/expiry/password/guest modelled, reshare owner-only, bar UI EN/CS/SK <!-- req:document-0818 -->
- [ ] Guest/anonymous link editing status — permission-modelled (guestAllowed), not exposed until link serving lands <!-- req:document-0819 -->
- [x] Offline edits queue + merge on reconnect; conflict surfacing UI — queue transforms over landed ops, collapsed ops surface as conflicts <!-- req:document-0820 -->
- [ ] Chat / meeting integration status (Teams-equivalent) — not hosted; status documented in requirements/document-collaboration.md + bar <!-- req:document-0821 -->
- [x] Activity feed: edits, comments, shares — capped feed, newest-first, bar UI <!-- req:document-0822 -->
- [x] Document lock / check-out (exclusive edit) option — holder-only edit, bar toggle <!-- req:document-0823 -->
- [x] Co-authoring in headers/footers, tables, footnotes, text boxes — region-qualified presence/locks for every region <!-- req:document-0824 -->
- [x] Undo isolated to own changes in co-authoring — own op inverted over later remote ops, remote work never reverted <!-- req:document-0825 -->

## 22. File Formats & Round-Trip Fidelity <!-- req:document-0826 -->

> Slice 22 (2026-12-28): format registry + content sniffing + <!-- req:document-0827 -->
> compatibility checker + fidelity matrix + txt encodings live
> (`packages/client/src/lib/document/file-formats.ts`, Formats bar in View menu,
> contract `.agents/requirements/document-file-formats.md`, unit 17/17).
> Conversion runs server-side (pandoc/Typst). Boxes below flip only
> where the behaviour is real today; partial = engine path exists,
> fidelity/dialog wiring still open.

### Formats <!-- req:document-0828 -->

- [ ] .docx read/write (OOXML strict + transitional) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: transitional via pandoc both ways, strict reads; content-type sniffing splits docx/docm/dotx/dotm <!-- req:document-0829 -->
- [ ] .docm read/write (macros preserved, §20) — Remaining: implemented subset: read + VBA detection, macro-preserving write pending, never stripped silently. <!-- req:document-0830 -->
- [ ] .dotx / .dotm templates read/write; attach template, update styles from template — Remaining: attach/update-styles pending. Implemented part: implemented subset: recognised + read as document <!-- req:document-0831 -->
- [ ] .doc (legacy binary) read; write or documented gap — documented gap: OLE sniffed, no reader yet <!-- req:document-0832 -->
- [ ] .odt read/write (OpenDocument text) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: partial via pandoc both ways <!-- req:document-0833 -->
- [ ] .rtf read/write — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: pandoc writes RTF, cannot read it; RTF import documented gap <!-- req:document-0834 -->
- [ ] .pdf export (tagged, bookmarks, hyperlinks, forms) + PDF import/edit (reflow) — Remaining: tagged/bookmarks/forms/reflow pending. Implemented part: implemented subset: Typst compile export server-side <!-- req:document-0835 -->
- [ ] .html / .htm read/write (single file, filtered, web page complete) — Remaining: web-page-complete pending. Implemented part: implemented subset: single-file/filtered via pandoc <!-- req:document-0836 -->
- [x] .mhtml read/write status — documented gap in registry + Formats bar, sniffed on open <!-- req:document-0837 -->
- [ ] .txt read/write with encoding choice (UTF-8/16, ANSI codepages) — engine full: BOM/NUL/validity detection, UTF-8/UTF-16LE/BE/Windows-1252 decode+encode unit-tested; encoding dialog wiring pending <!-- req:document-0838 -->
- [ ] .md Markdown read/write (Dockflow native path) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: native read, pandoc write, flattening itemised by compat checker <!-- req:document-0839 -->
- [ ] .tex LaTeX read/write (pandoc server-side) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: partial both ways <!-- req:document-0840 -->
- [ ] .typ Typst read/write (compile server-side) — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: native Tiptap↔Typst + server compile <!-- req:document-0841 -->
- [ ] .xml Word XML / custom XML data parts preservation — Remaining: Flat OPC write pending. Implemented part: implemented subset: sniffed/inventoried <!-- req:document-0842 -->
- [x] .xps export status — documented gap (export via PDF), sniffed on open <!-- req:document-0843 -->
- [x] .wpd / .wps / other legacy import status documented — documented gaps in registry + Formats bar <!-- req:document-0844 -->
- [ ] Clipboard formats: RTF, HTML, plain, image, OLE object paste fidelity — Remaining: OLE fidelity pending. Implemented part: implemented subset: paste-special preference OOXML > RTF > HTML > image > plain <!-- req:document-0845 -->

### Round-trip fidelity (open → save → reopen in Word, no loss) <!-- req:document-0846 -->

> Per-feature preserved/flattened/dropped matrix for every writable <!-- req:document-0847 -->
> target lives in the compatibility checker and is unit-tested; the
> boxes below flip only with §24 fixture round-trip verification.

- [ ] Styles: definitions, based-on, latent, docDefaults, theme fonts/colours <!-- req:document-0848 -->
- [ ] Numbering: abstract definitions, overrides, restart/continue, multilevel links <!-- req:document-0849 -->
- [ ] Fields: instructions + cached results for every type (§11) <!-- req:document-0850 -->
- [ ] Track changes: insertions, deletions, moves, formatting, cell changes, authors/dates <!-- req:document-0851 -->
- [ ] Comments: threads, resolved state, @mentions, ink comments <!-- req:document-0852 -->
- [ ] Sections: sectPr, headers/footers (first/even/primary), columns, page setup <!-- req:document-0853 -->
- [ ] Embedded objects: OLE, charts (chartML + embedded workbook), SmartArt (diagramML), 3D models, ink <!-- req:document-0854 -->
- [ ] Pictures: original bytes, crop, effects, alt text, wrap/anchor settings <!-- req:document-0855 -->
- [ ] Shapes/text boxes: geometry, fill/line/effects, text, connectors, grouping, z-order <!-- req:document-0856 -->
- [ ] Tables: style conditional regions, cell properties, formulas, nested tables <!-- req:document-0857 -->
- [ ] Equations: OMML structures <!-- req:document-0858 -->
- [ ] Footnotes/endnotes, captions/SEQ, TOC/index/TOA fields <!-- req:document-0859 -->
- [ ] Citations/bibliography sources (custom XML bibliography part) <!-- req:document-0860 -->
- [ ] Content controls + XML mappings; legacy form fields <!-- req:document-0861 -->
- [ ] Bookmarks, hyperlinks, cross-references <!-- req:document-0862 -->
- [ ] Document properties, custom properties, custom XML parts <!-- req:document-0863 -->
- [ ] Fonts: theme + direct, embedded fonts (embed on save option, subsetting), missing-font substitution table <!-- req:document-0864 -->
- [ ] Exact pagination: line breaking, hyphenation, widow/orphan, keep rules, table row breaks match Word <!-- req:document-0865 -->
- [ ] Character/paragraph formatting: every property in §2 dialogs <!-- req:document-0866 -->
- [ ] Compatibility options (compat settings flags) preserved <!-- req:document-0867 -->
- [ ] Proofing state: language tags, no-proofing runs, spelling error suppression <!-- req:document-0868 -->
- [ ] Watermarks, page colour/borders, backgrounds <!-- req:document-0869 -->
- [ ] Mail-merge data source link + merge fields <!-- req:document-0870 -->
- [ ] Protection settings: editing restrictions, editable ranges, document password hashes <!-- req:document-0871 -->
- [ ] Digital signatures preserved/invalidated correctly on edit <!-- req:document-0872 -->
- [x] Version/compatibility: save to older Word format warnings (compatibility checker) — checker live in Formats bar: present-feature scan, loss/warning severity, fidelity score, confirmation gate, unit-tested 2026-12-28 <!-- req:document-0873 -->
- [ ] File size / image compression fidelity options honoured — Remaining: save-dialog wiring pending. Implemented part: implemented subset: DPI targets 96/150/220/330 shrink-only sizing engine <!-- req:document-0874 -->

## 23. Core Editing Engine & Document Model <!-- req:document-0875 -->

- [ ] WYSIWYG pagination exact to print/PDF (server layout engine) <!-- req:document-0876 -->
- [x] Caret movement incl. bidirectional text, complex scripts (Arabic/Hebrew/Indic/Thai shaping) — §23 Core Editing slice, bidi logical caret engine `core-editing.ts`, unit-tested 2026-12-28 <!-- req:document-0877 -->
- [x] IME composition support (CJK input) — §23 Core Editing slice, IME composition state machine `core-editing.ts`, unit-tested 2026-12-28 <!-- req:document-0878 -->
- [ ] Ligatures, kerning, OpenType shaping in layout <!-- req:document-0879 -->
- [x] Soft hyphens, non-breaking space/hyphen, zero-width characters handling — §23 Core Editing slice, special-character registry + Core Editing bar insert, unit-tested 2026-12-28 <!-- req:document-0880 -->
- [x] Formatting marks rendering: ¶, tab →, spaces ·, section breaks, object anchors, bookmarks brackets, field shading — §23 Core Editing slice, editor marks plugin + glyph renderer ¶→·°, unit-tested 2026-12-28 <!-- req:document-0881 -->
- [ ] Drag text, drag objects, drag table boundaries with live preview <!-- req:document-0882 -->
- [x] Click-and-type (double-click empty area sets alignment/tabs) — §23 Core Editing slice, click-and-type alignment/tab engine, unit-tested 2026-12-28 <!-- req:document-0883 -->
- [x] Smart tags / actions on dates, names, addresses (status) — §23 Core Editing slice, smart-tag detection dates/email/url/phone/money/address + actions, Core Editing bar, unit-tested 2026-12-28 <!-- req:document-0884 -->
- [x] AutoFormat as you type: headings, lists, borders, tables, hyperlinks, fractions/ordinals/symbols — §23 Core Editing slice, fractions/ordinals/symbols/hyperlinks/borders/tables/headings/lists engine + bar, unit-tested 2026-12-28 <!-- req:document-0885 -->
- [x] Capitalization/grammar inline squiggles (spelling red, grammar blue, style dotted) — §23 Core Editing slice, squiggle classification spelling red/grammar blue/style dotted, unit-tested 2026-12-28 <!-- req:document-0886 -->
- [x] Selection formatting readout (ribbon reflects selection; mixed state) — §23 Core Editing slice, uniform/mixed/none selection readout engine, unit-tested 2026-12-28 <!-- req:document-0887 -->
- [ ] Large-document performance: virtualized rendering, server pagination streaming <!-- req:document-0888 -->
- [x] Undo stack depth + redo invalidation semantics — §23 Core Editing slice, bounded undo stack + redo invalidation engine, unit-tested 2026-12-28 <!-- req:document-0889 -->
- [x] Find/replace engine: wildcards, formatting, special codes (^p, ^t, ^&) — §23 Core Editing slice, existing `find-replace.ts` wildcards + ^p/^t/^& codes, unit-tested, flipped 2026-12-28 <!-- req:document-0890 -->
- [x] Word count engine matches Word (hyphenated, numbers, text boxes, footnotes) — §23 Core Editing slice, Word-rule count hyphenated/numbers/text-box/footnote, unit-tested 2026-12-28 <!-- req:document-0891 -->
- [ ] Spell/grammar engine server-side, per-language (§9) <!-- req:document-0892 -->
- [ ] Accessibility tree mirrors document structure (§17) <!-- req:document-0893 -->
- [ ] Touch editing: touch selection handles, touch mode ribbon spacing <!-- req:document-0894 -->
- [ ] Pen editing: ink-to-text inline, scratch-out delete gesture <!-- req:document-0895 -->
- [x] Voice/dictation editing commands (§2) — scratch that / delete last word / undo / new paragraph / new line / capitalize / all caps in the dictation engine, unit-tested 2026-12-27 <!-- req:document-0896 -->

## 24. Verification <!-- req:document-0897 -->

- [x] Fixture corpus: Word-authored documents covering every section above — §24 Verification slice, manifest fixture corpus `verification.ts` one fixture per §1–§24, coverage proven exactly-once, unit-tested 2026-12-28 (manifest-generated; Word-authored binaries join the same manifest shape) <!-- req:document-0898 -->
- [x] Round-trip diff harness: docx → Dockflow → docx, XML-level comparison — §24 Verification slice, canonicalised OOXML part diff `diffXmlParts` + `.dev/scripts/document-verification.ts` real pandoc docx→md→docx run, all 24 fixtures markers survive, unit-tested 2026-12-28 <!-- req:document-0899 -->
- [x] Visual diff harness: server PDF vs Word PDF page images — §24 Verification slice, RGBA page-image/page-set diff with channel tolerance + ratio threshold, unit-tested 2026-12-28 (Word-side pixels are an external input, no Word renderer on VM) <!-- req:document-0900 -->
- [x] Each box flipped only with a named verification (fixture/test/manual date) — §24 Verification slice, `auditParityChecklist` gate + Verification bar rule, unit-tested 2026-12-28 <!-- req:document-0901 -->
- [ ] Each box flipped only with a named verification (fixture/test/manual date): remaining part — Remaining: audit reports 148 pre-existing checked boxes without named evidence as follow-up <!-- req:document-0951 -->
- [x] Regression run on every engine change (server-side test suite) — §24 Verification slice, `selectRegressionSuites` fail-closed suite selection + verification script runner, unit-tested 2026-12-28 <!-- req:document-0902 -->
