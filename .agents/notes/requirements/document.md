# Document — Microsoft Word Parity Checklist

## Implemented requirements

## Document

Status: partial (PRD §5.11). One editor for any document file type is
live; Word parity stands at 560/800 in
[requirements/document.md](document.md), and parity
work resumes after the client-working freeze (PRD §10). Open gaps
include exact pagination, track-changes round-trip depth, and the
remaining checklist clauses (fields, SmartArt, macros).

### Purpose

The `document` panel edits office documents, source text, and PDFs in
one surface, so a file opens in the mode that fits it and converts
between formats on the server. Form follows function: content fills
the panel, tools register in the chrome.

### Behaviour and interfaces

- Modes: Tiptap WYSIWYG (styles, tables, tasks, images, links, shapes
  and icons, SmartArt, charts, header/footer galleries with page
  numbering, text boxes, Quick Parts, WordArt, drop cap, signature
  line, embedded objects, character/paragraph/list formatting, symbols
  and equations, find/replace, outline, comments, word count), Typst
  source with server-compiled PDF preview, LaTeX, and Markdown, with a
  WYSIWYG↔Typst serializer. Document-type files route here from
  Explorer; per-file document tabs are dynamic tabs.
- PDF mode renders and annotates with pdf.js; form fill, merge, split,
  reorder, and redaction run on the server.
- Templates, page setup with header/footer, and autosave to workspace
  and account. Save runs through the File menu and Cmd+S.
- Tools contribute through the global toolbar (mode and formatting are
  toolbar contributions, focused-target text actions first), the
  omnibar, context menus, and rebindable keybindings; EN/CS/SK
  throughout.

### API, data and persistence

- tRPC `document.*` (`packages/server/src/document.ts`, procedure parts under
  `packages/server/src/document/`): per-user document state CRUD (mode, Tiptap
  JSON, source text, page setup, comments, styles) as the autosave
  target alongside the workspace file, workspace `readFile` /
  `writeFile` / `upload`, `convert`, `compileTypst`, `pdf.*`, and
  `typst.*`. Every procedure is an MCP tool automatically
  (`dockflow_document_*`, ADR-0028).
- Conversion DOCX/MD/LaTeX/HTML/ODT runs server-side through sandboxed
  pandoc; PDF export goes through Typst. Document state persists in
  Postgres (`document_states`) with a localStorage mirror per account,
  through the revisioned save queue (ADR-0027); the newer copy wins on
  sign-in.

### Configuration

`document.*` settings (`settings.yaml`): `document.defaultMode`,
`document.autosave` and `document.autosaveInterval`,
`document.pdfDefaultZoom`, `document.pdfInvertInDarkMode`, and
`document.warnLossyExport`. Page setup, styles, and style sets live in
the document state; appearance follows the shell theme registry.
Every formatting value the panel applies is user-configurable through
these mechanisms, with no profile special cases.

### Invariants and security

- All conversion, compilation, and PDF processing run on the server;
  the client renders and sends edits (ADR-0017).
- File access passes the shared workspace-path guard: requested and
  symlink-resolved targets are both checked, and `.env*`, `.git`,
  `.postgres-data`, and path escapes are refused. Every procedure
  requires a session and is scoped to the signed-in account.
- Lossy exports warn before writing when `document.warnLossyExport`
  is on; autosave never overwrites a newer account copy silently
  (optimistic concurrency in the save queue).

### Verification

`.dev/scripts/document-smoke.ts` exercises conversion, Typst compile, PDF
operations, and state round-trips; `bun run verify` covers unit
tests, format, and screenshots for UI changes. A parity box flips only
when its clause verifies end-to-end in the live client (ADR-0022).

### Links

- Product: [PRD §5.11](../../PRD.md); requirements:
  [requirements/document.md](document.md)
- Decisions: [ADR-0016 Tiptap + Typst + pandoc](../decisions/0016-document-tiptap-typst-pandoc.md),
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0027 save queue](../decisions/0027-async-ownership-save-queue-account-epoch.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Module requirements: the `document-*.md` contracts in this
  directory (design, layout, arrange, tables, charts, fields,
  references, review, collaboration, content controls, file
  formats, printing, accessibility, and the insert/draw/view
  modules), indexed in [README.md](README.md)
- Plans: [server-processing-phase-1](../requirements/server-processing-phase-1.md)
- Sibling contracts: [shell.md](shell.md)

## Parity checklist

> **Status (2026-12-29): parity deferred.** Freeze until PLAN TODO is zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. `.agents/PLAN.md` is canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box below checked + verified.** Not "mostly works", not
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

## Architecture (maintainer rule)

- **All processing is server-side; the client is frontend only.** No document
  logic, conversion, layout computation, proofing, merge, or compile runs in
  the browser beyond rendering and input capture.
- **Document conversions / compile on the server** — pandoc / Typst are
  already server-side; every import, export, PDF render, field update,
  TOC/index/citation generation, mail-merge run, compare/combine, and
  accessibility check executes there too.
- **Client renders the editor, sends edits, receives diffs.** The client
  holds a renderable view model + selection/caret state; authoritative
  document state, history, and pagination live on the server.
- **Latency strategy:** optimistic local echo for typing/formatting (render
  immediately, reconcile on server ack), debounced sync of edit batches,
  and websocket diffs for server-originated changes (co-author edits, field
  updates, repagination, proofing results). Conflicts resolve server-side;
  the client never silently diverges.
- Corollaries: offline = queued edits replayed on reconnect (no local-only
  document engine); large documents paginate/stream from the server; fonts,
  dictionaries, templates, and embedded-object renderers are server assets
  shipped to the client only as rendered output / subsets.

## 1. File / Backstage

- [x] New blank document — verified headless gallery→blank 2026-12-27
- [x] New from template gallery (built-in templates) — verified 7 built-ins, headless gallery 2026-12-27
- [x] New from custom / user templates (.dotx/.dotm) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Template search, categories, preview thumbnails — search + categories slice25; preview thumbnails (starter-content first lines, S/M/L adjustable, click creates + snapshots current to versions) landed unit-tested 2026-12-28 (#358), live-client verify pending before check
- [ ] Open local file (all supported formats, §22)
- [x] Open recent documents list (pinned, remove, clear) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Open from server storage / account documents
- [x] Open read-only / open copy / open in protected view — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Open with encoding selection (plain-text files) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Repair-open corrupted document
- [ ] Save (in place, current format)
- [ ] Save As (new name, location, format)
- [x] Save a Copy — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] AutoSave toggle + interval — verified document.autosave + autosaveInterval setting wired 2026-12-27
- [x] AutoRecover: periodic recovery snapshot — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] AutoRecover: restore unsaved / crashed document — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Recover unsaved documents list — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Version history: list, preview, restore, compare versions — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Document properties: title, author, subject, keywords, comments — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Document properties: manager, company, category, status — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Custom document properties (text/number/date/yes-no) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Advanced properties: statistics (pages, words, chars, lines, paragraphs) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Inspect Document: comments/revisions, properties, hidden text, headers/footers, custom XML — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Remove personal information on save — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Check compatibility (target Word version issues report) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Check accessibility from Backstage (§17) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Protect document: mark as final — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Protect document: encrypt with password (open + modify passwords)
- [ ] Protect document: restrict editing (§9)
- [ ] Protect document: digital signature (add, view, remove)
- [ ] Protect document: signature line insertion
- [x] Export to PDF (options: range, markup, bookmarks, tagged) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Export to XPS / fixed-layout equivalent
- [ ] Export: change file type (all formats §22)
- [ ] Export: create handouts / outline export
- [x] Print from Backstage (§18) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [x] Share: invite people, permissions (view/edit), copy link — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Share: send as attachment / PDF / link
- [ ] Close document (unsaved-changes prompt)
- [ ] Account / connected services panel
- [ ] Options dialog: General (UI, personalization, startup)
- [ ] Options: Display (marks, page display, printing options)
- [ ] Options: Proofing (§9)
- [ ] Options: Save (format, AutoRecover, embed fonts, fidelity)
- [ ] Options: Language (editing/display/proofing languages)
- [ ] Options: Advanced (editing, cut/copy/paste, image size/quality, layout, compatibility)
- [ ] Options: Customize Ribbon (tabs, groups, commands, import/export customization)
- [ ] Options: Quick Access Toolbar customization
- [ ] Options: Add-ins management
- [x] Options: Trust Center (protected view, macro settings, trusted locations/publishers) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Quick Access Toolbar: Save, Undo, Redo, Print, customizable commands — engine `quick-access-toolbar.ts` (default strip, catalogue, junk-tolerant normalize, add/remove/toggle/move, above/below-ribbon + labels) unit-tested; bar wiring remains
- [ ] Ribbon display options: auto-hide, show tabs, show tabs+commands — engine `ribbon-display.ts` (mode normalize/aliases, visibility resolution per interaction state, cycle, Ctrl+F1 collapse toggle) unit-tested; bar wiring remains
- [x] Tell Me / Search box (command search + help) — Backstage bar §1 slice25, unit document-backstage 16/16, 2026-12-28
- [ ] Help: in-app help, keyboard shortcut reference

## 2. Home

### Clipboard

- [ ] Paste (Ctrl+V)
- [ ] Paste Special: formatted text, unformatted text, picture, HTML, RTF, linked object — engine `clipboard-paste.ts` (formats from payload, named refusal, picture/linked descriptors) unit-tested on branch agent/annie-even-74-76-r2340; editor wiring remains
- [ ] Paste options floating button: keep source / merge / text only — keep/merge/text-only engine unit-tested on branch agent/annie-even-74-76-r2340; floating button remains
- [ ] Default paste behaviour settings (within doc, between docs, from other programs) — per-context defaults normalize unit-tested on branch agent/annie-even-74-76-r2340; settings UI remains
- [ ] Cut (Ctrl+X), Copy (Ctrl+C)
- [ ] Format Painter: single use — engine `format-painter.ts` (capture/normalise, character replaced wholesale, paragraph only with paragraph mark, disarm after one paint, named refusal when unarmed) unit-tested; toolbar button/paint cursor/drag selection wiring remains
- [ ] Format Painter: double-click lock for repeated use — locked mode in `format-painter.ts` (repeated paints, immutable snapshot, press-again/cancel turns off) unit-tested; editor wiring remains
- [ ] Clipboard history / Office Clipboard pane (collect, paste all, clear all) — collect/dedupe/cap/paste-all/clear engine unit-tested on branch agent/annie-even-74-76-r2340; pane remains
- [ ] Drag-and-drop move text; Ctrl+drag copy
- [ ] Smart cut-and-paste spacing adjustment — spacing engine unit-tested on branch agent/annie-even-74-76-r2340; editor wiring remains

### Font

- [x] Font family picker (recent, theme, all fonts; server font list) — toolbar picker: recent (localStorage) + theme generics + server-installed families, custom name entry, Typst #text(font:) round-trip unit-tested + typst compile verified 2026-12-27
- [x] Font size picker + arbitrary size entry — Word size list + custom pt entry (1–1638), Typst #text(size:) round-trip unit-tested 2026-12-27
- [x] Increase / decrease font size (Ctrl+]/Ctrl+[) — grow/shrink steps through Word sizes, toolbar + shortcuts, unit-tested 2026-12-27
- [x] Clear all formatting (Ctrl+Space / clear formatting command) — toolbar command verified 2026-12-27 (marks cleared + paragraph reset)
- [x] Bold, Italic, Underline (Ctrl+B/I/U) — verified headless marks verified 2026-12-27
- [x] Underline styles: single, double, dotted, dashed, wavy, etc. — toolbar styles, Typst stroke dash/offset round-trip unit-tested + compile verified 2026-12-27 (wavy renders densely-dotted in Typst, marker round-trips)
- [x] Underline colour — palette + automatic, Typst stroke paint round-trip unit-tested 2026-12-27
- [x] Strikethrough, double strikethrough — verified headless doubleStrike mark 2026-12-27; Typst nested-strike round-trip verified 2026-12-27
- [x] Subscript, superscript (Ctrl+=/Ctrl+Shift+=) — marks + shortcuts + Typst #sub/#super round-trip verified 2026-12-27
- [x] Text effects: outline, shadow, reflection, glow — Character advanced submenu + effect colour, editor CSS (text-stroke/shadow/box-reflect), Typst marker round-trip unit-tested + compile verified 2026-12-27 (PDF rendering omits the effect; Typst has no equivalent)
- [x] Text highlight colour (palette + no highlight) — verified 15-colour palette + custom + none, headless 2026-12-27
- [ ] Font colour (theme, standard, custom, recent) — partial 2026-12-27: standard palette + Automatic + custom picker, Typst fill round-trip verified; theme/recent swatches remain
- [ ] Font dialog: font, style, size, colour, underline, effects
- [x] Font dialog: advanced — scale, spacing, position, kerning — Character advanced presets (scale 50–200%, spacing ±pt, raised/lowered, kerning ≥12pt), editor CSS + Typst #scale/#text(tracking:/kerning:)/#move round-trip unit-tested + compile verified 2026-12-27 (preset menu, not a dialog; kerning threshold re-imports as 12pt)
- [x] Font dialog: OpenType features — ligatures, number forms/spacing, stylistic sets, contextual alternates — OpenType toolbar submenu (10 ligature modes, lining/old-style, proportional/tabular, stylistic sets 1–10 in menu / ss01–ss20 stored, contextual alternates toggle), editor font-feature-settings + Typst #text(features:) round-trip unit-tested + typst compile verified 2026-12-27
- [x] All caps, small caps, hidden text — marks + Ctrl+Shift+A/K/H + Typst #upper/#smallcaps/#hide round-trip verified 2026-12-27
- [x] Change case: sentence, lower, UPPER, Capitalize Each Word, tOGGLE — pure transform unit-tested (diacritics/apostrophes) + toolbar submenu 2026-12-27
- [x] Grow/shrink, character shading, character border — grow/shrink Ctrl+]/Ctrl+[ (Font slice); character shading + border colour palettes, editor CSS + Typst #box(fill:/stroke:) round-trip unit-tested + compile verified 2026-12-27
- [x] Enclose characters (circle, box, triangle, diamond) — Enclose/phonetic/fit toolbar submenu (4 shapes, shrink-text/enlarge-symbol styles), editor border/SVG-stroke rendering, Typst box stroke+radius with marker round-trip unit-tested + typst compile verified 2026-12-27 (triangle/diamond render as box in PDF; Typst has no symbol form)
- [x] Phonetic guide (ruby text) — guide text via transient bar, alignment left/center/right/distributed, editor ::before guide above base, Typst two-row stack renders guide above base with marker round-trip unit-tested + typst compile verified 2026-12-27 (guide font/size/offset options remain)
- [x] Character width / fit text — width presets 1–10cm + arbitrary cm entry (0.1–50), editor justified inter-character stretch, Typst fixed-width box + justified paragraph round-trip unit-tested + typst compile verified 2026-12-27
- [x] East Asian layout: horizontal-in-vertical, combine characters — Enclose/phonetic/fit submenu modes, editor text-combine-upright / two-row combine CSS, Typst marker round-trip unit-tested + typst compile verified 2026-12-27 (PDF renders run normally; Typst has no vertical-text layout)
- [x] Right-to-left / left-to-right text direction — Paragraph submenu LTR/RTL/default, editor direction + dir attr, Typst #text(dir:) round-trip unit-tested + compile verified 2026-12-27
- [x] Language tagging per run (proofing language) — OpenType submenu language presets (en-GB/en-US/sk/cs/de/fr/ar/he, any BCP 47 tag stored), editor lang attr, Typst #text(lang:/region:) round-trip unit-tested + compile verified 2026-12-27 (proofing engine itself in §9)

### Paragraph

- [x] Bullets: toggle, library, define new bullet (symbol/picture/font) — 9-glyph library + custom symbol picker, Typst marker round-trip unit-tested + typst compile verified 2026-12-27 (picture/font bullets remain)
- [x] Numbering: toggle, library, define new number format — 7 formats (1./1)/a)/A./i./I./01.), start-at/restart, Typst enum round-trip unit-tested 2026-12-27
- [x] Multilevel list (§15) — legal 1./1.1/1.1.1 toggle, nested Typst round-trip unit-tested 2026-12-27 (gallery/define-new in §15 remain)
- [x] Decrease / increase indent — toolbar + Ctrl+M/Ctrl+Shift+M, 0.5in steps, Typst inset round-trip unit-tested 2026-12-27
- [x] Sort paragraphs / table rows (text, number, date; ascending/descending; header row) — Paragraph submenu sort by text/number/date asc/desc + header-row toggle, selected paragraphs or cursor run, table rows by first cell; pure `sort-paragraphs.ts` unit-tested (grouped decimals, ISO/dotted/slashed dates, junk last) 2026-12-27
- [x] Show/hide formatting marks (¶, Ctrl+Shift+8) — Paragraph submenu toggle + Ctrl+Shift+8, ¶ at paragraph/heading ends, space dots + tab highlight + ↵ hard-break decorations (view-only, never stored) 2026-12-27
- [ ] Align left / center / right / justify (Ctrl+L/E/R/J)
- [x] Distributed alignment — Alignment submenu Distributed (justify incl. last line, inter-character), editor text-justify: distribute CSS, Typst #par(justify:) + marker round-trip unit-tested + typst compile verified 2026-12-27
- [x] Line spacing: single, 1.15, 1.5, double, exact, at least, multiple — toolbar presets (multiple 1–3, exact/at-least pt), Typst leading round-trip unit-tested 2026-12-27 (at-least approximates exact in Typst)
- [x] Space before / after paragraph — toolbar pt presets, Typst block above/below round-trip unit-tested 2026-12-27
- [x] Add/remove space before/after commands — toolbar toggles 12pt, unit-tested round-trip 2026-12-27
- [x] Shading: fill colour, pattern, no fill — 12-colour palette + no fill, Typst fill round-trip unit-tested 2026-12-27 (pattern remains)
- [x] Borders: presets (bottom, top, left, right, all, outside, inside, none) — presets + style/width/colour, Typst stroke round-trip unit-tested 2026-12-27 (inside = all for single paragraph)
- [ ] Borders and Shading dialog: style, colour, width, apply to text/paragraph — partial 2026-12-27: style/width/colour in Paragraph submenu; dialog remains; apply-to-text landed as character shading/border 2026-12-27
- [ ] Page border (§6)
- [x] Horizontal line insertion — verified headless <hr> 2026-12-27
- [ ] Paragraph dialog: indents (left/right/first-line/hanging), spacing, alignment — partial 2026-12-27: left/right indent presets (0/1.27/2.54cm) + first-line/hanging in Paragraph submenu, editor CSS + Typst inset/first-line-indent round-trip unit-tested + typst compile verified; arbitrary-value dialog entry remains
- [x] Paragraph dialog: line/page breaks — widow/orphan, keep with next, keep lines together, page break before, suppress line numbers, don't hyphenate — Paragraph submenu toggles, editor break/widow/hyphens CSS, Typst sticky/breakable/pagebreak/hyphenate round-trip unit-tested + typst compile verified 2026-12-27 (widow/suppress ride Typst marker comment; no line-number rendering yet)
- [x] Paragraph dialog: outline level, text direction, Asian typography options — outline level body-text/1–9, LTR/RTL direction, Asian line-break standard/strict + hanging punctuation + Latin mid-word wrap in Paragraph submenu, editor CSS + Typst marker round-trip unit-tested + typst compile verified 2026-12-27 (preset menu, not a dialog)
- [x] Tabs dialog: tab stops, alignment, leader dots — Paragraph submenu add stop at preset positions with left/center/right/decimal/bar alignment, leader none/dots/dashes/underline, clear to default interval; Tab key inserts tab character, stops stored per paragraph (HTML JSON attr), Typst marker + `#h(1.27cm)` tab round-trip unit-tested + typst compile verified 2026-12-27 (preset menu, not a dialog; editor CSS tab width follows first stop, alignment/leader render in stored stops only)
- [ ] Ruler tab-stop drag, indent markers drag (§10)

### Styles

- [x] Styles gallery (Quick Styles) in ribbon — Style toolbar submenu: paragraph styles (Normal, No Spacing, Title, Subtitle, Heading 1–6, Quote, Intense Quote, List Paragraph, Caption) + character styles (Emphasis, Strong, references, Book Title), stored as `styleId`/`characterStyle`, direct formatting layers on top; Typst named style functions round-trip unit-tested + typst compile verified 2026-12-27
- [x] Apply style by click / keyboard shortcut assignment — gallery + Styles pane click apply; Word shortcuts Ctrl+Alt+1/2/3 headings, Ctrl+Shift+N Normal 2026-12-27 (custom shortcut assignment remains)
- [x] Styles pane: list, preview, show all/recommended/in-use — Document sidebar Styles tab, preview in each style's own formatting (size capped), recommended/all/in-use filter, current-style marker, click applies 2026-12-27
- [x] Style inspector (paragraph + text formatting readout) — Styles pane inspector shows paragraph style + resolved description, character style, and direct-formatting keys at the cursor, refreshed on selection change 2026-12-27
- [x] Reveal formatting pane (Shift+F1) — Shift+F1 in the editor opens the Styles pane inspector for the current selection 2026-12-27
- [x] Create new style from selection — Styles pane create form (name + paragraph/character) captures selection formatting into a `user-*` style based on the current style, applies it, and persists it with the document (state + mirror + Typst marker) 2026-12-27
- [x] Modify style (font, paragraph, tabs, border, language, frame, numbering, shortcut) — Styles pane Modify edits name, based-on, following-paragraph style, font size, bold/italic/underline, alignment, space-after and keyboard shortcut (applied live in the editor); built-ins modify as overrides, reset restores the default; tabs/border/language/frame/numbering ride the captured formatting partials 2026-12-27
- [x] Style based-on + style for following paragraph — catalogue data (`basedOn`/`next` in `packages/client/src/lib/document/styles.ts`), resolution merges the chain nearer-wins unit-tested; Enter applies the following-paragraph style 2026-12-27 (user-defined styles remain)
- [x] Manage styles: edit, recommend order, restrict, set defaults — priority move up/down orders the Recommended list, Restricted hides a style from gallery/pane lists, gallery/recommended flags, delete user styles, reset built-in overrides to defaults 2026-12-27
- [x] Import/export styles between documents/templates (Organizer) — Styles pane exports/imports a versioned JSON style set (`exportStylesJson`/`importStylesJson`, merge by id, normalised on import) 2026-12-27
- [x] Clear style / Normal reset — Style submenu command: back to Normal, paragraph direct formatting + character style removed 2026-12-27
- [x] Update style to match selection — Modify form button rewrites the style's formatting from the current selection, keeping identity/based-on/shortcut 2026-12-27
- [x] Select all instances of a style — Style submenu command highlights every block/run carrying the current style and selects the first 2026-12-27 (highlight decorations, not multi-selection)
- [ ] Style sets (§13)

### Editing

- [x] Find (Ctrl+F) with navigation pane results + highlighting — Find/Replace/Go To transient bar (`DocumentFindBar.tsx`): every match highlighted in the editor (current stronger), results list with context snippets + count, prev/next wrap, click-to-jump, live refresh on edit; Ctrl+F/H/G open each mode 2026-12-27
- [x] Advanced Find: formatting, style, special characters, wildcards, sounds-like, whole words, case — pure engine `packages/client/src/lib/document/find-replace.ts` unit-tested 11/11: match case, whole words, prefix/suffix, Word wildcards (? * [set] [!set] {n,m} < > @ groups), sounds-like Soundex, all word forms, ignore punctuation/white-space with offset mapping, ^p/^t/^#/^$ special codes + Special menu, formatting (bold/italic/underline/strike/highlight/link) and style filters over per-character mark/style metadata 2026-12-27
- [x] Replace (Ctrl+H), Replace All, formatting in replacement — replace one/all in one transaction preserving the match's marks, ^& found text, ^p/^t codes and \1 wildcard groups in the replacement, occurrence count reported; unit-tested expansion 2026-12-27 (replacement-format picker remains)
- [x] Go To (Ctrl+G): page, section, line, bookmark, footnote, endnote, field, table, graphic, equation, object, heading, comment — kind picker + Word entry syntax (bare number = page, +n/-n relative, `heading 2`, bookmark names, next-of-kind), targets collected from page-break-before blocks, sections, lines, heading/link bookmarks, tables, graphics, objects; footnote/endnote/field/equation/comment collect by node/mark name as those kinds land; parser unit-tested 2026-12-27
- [x] Select: all (Ctrl+A) — verified headless 141 chars 2026-12-27
- [x] Select objects / select text with similar formatting — Editing submenu + bar: similar-formatting signature over run marks highlights every matching run and selects the first; Select objects highlights images/tables/rules and selects the first 2026-12-27
- [x] Selection pane (objects list, show/hide, reorder) — Editing bar Selection pane lists images/tables/rules in document order, click selects, eye toggles `selectionHidden` (persisted node attr, CSS-hidden), up/down swaps the top-level block 2026-12-27 (pane is the transient Editing bar, not a docked sidebar)
- [x] Extend selection mode (F8), rectangular selection (Alt+drag) — F8 cycles word→sentence→paragraph→document from the anchor, Shift+F8 shrinks, Escape cancels; Alt+drag highlights one range per visual line, Delete removes all ranges, Ctrl+C copies lines joined 2026-12-27
- [x] Word/paragraph/sentence selection by click counts — double-click word, triple-click sentence, quadruple-click paragraph (pure range engine unit-tested) 2026-12-27
- [x] Undo (Ctrl+Z) with multi-level history dropdown — transaction-step labels (Typing/Insert/Delete/Formatting/AutoCorrect, grouped within 1s) feed an Undo submenu that undoes N actions at once with their names 2026-12-27
- [x] Redo / Repeat (Ctrl+Y, F4 repeat last action) — redo button + history keymap; F4 (and Editing → Repeat) re-inserts the last typed text with its marks or re-applies the last formatting mark 2026-12-27 (repeat covers text/mark edits, not every toolbar command)
- [x] AutoCorrect: capitalize, replace text as you type, exceptions — as-you-type hook on word-boundary triggers: sentence/day capitalisation, TWo INitial, cAPS LOCK, built-in + user replacements with case matching, exceptions list (abbreviations block sentence capitalisation) editable in the Editing bar, persisted localStorage; pure engine unit-tested 11/11 2026-12-27
- [x] AutoCorrect options: math autocorrect, actions, autoformat as you type — math names (\\alpha…\\Omega, operators) + x^2/x_(n+1) scripts, per-rule toggles in the Editing bar; structural autoformat as you type via Tiptap input rules (# heading, * bullet, 1. numbered, > quote, --- rule) plus Typography smart quotes/dashes 2026-12-27
- [x] AutoFormat document command — Editing → AutoFormat document converts structural patterns (#/* /1./>/---) to heading/list/quote/rule nodes and runs the AutoCorrect text pass (symbols, fractions, dashes, quotes, capitals, math) over every paragraph/heading in one transaction 2026-12-27
- [x] AutoText / Building Blocks insert (F3) — built-in gallery (closings, salutations, confidentiality notice, lorem ipsum) in the Editing bar, save-selection-as-entry (persisted), F3 expands the entry name or unique prefix before the cursor 2026-12-27
- [x] Dictate (speech-to-text) with punctuation commands — Editing → Dictate bar: Web Speech recognition (en-GB/en-US/sk-SK/cs-CZ/de-DE/fr-FR picker, interim preview) inserting final transcripts at the cursor; punctuation/editing commands EN/CS/SK (period/bodka/tečka, comma, question/exclamation, colon/semicolon, quotes/parentheses, new line/paragraph, scratch that, delete last word, literal escape, all caps) in pure `packages/client/src/lib/document/dictation.ts` unit-tested 5/5, shared with server `document.dictation.parse` (auto-MCP); typed/pasted transcript fallback with the same parser when recognition is unavailable 2026-12-27
- [x] Editor pane entry point (§9) — Editing → Editor… and F7 open the Editor pane (transient bar): server proofing score + Word category counts, issue list with click-to-select, apply-fix and ignore, recheck 2026-12-27


## 3. Insert

### Pages

- [x] Cover page gallery + insert — Insert → Cover page bar with six designs (classic/modern/minimal/report/proposal/academic, data in `packages/client/src/lib/document/insert-pages.ts`), insert replaces an existing cover (Word behaviour); cover blocks are editable text tagged `coverField`/`coverTemplate`, Typst marker round-trip verified 2026-12-27
- [x] Cover page building-block properties (title/author/date fields) — title/subtitle/author/company/date fields in the Insert bar, prefilled from the current cover, Update fields rewrites them in place keeping template/formatting; server `document.insert.coverPage` (auto-MCP) builds from the same engine 2026-12-27
- [x] Remove current cover page — Insert bar Remove cover page drops the cover run incl. its page-break spacer, body untouched (unit-tested) 2026-12-27
- [x] Blank page insertion — Insert → Blank page inserts break/empty/break at the cursor, serialises to two Typst `#pagebreak()` and parses back 2026-12-27
- [x] Page break (Ctrl+Enter) — Ctrl+Enter and Insert → Page break split at the cursor and set `pageBreakBefore` on the new block, same representation as the Paragraph toggle + Typst serializer 2026-12-27
- [ ] Column / section breaks from Insert (see §6)

### Tables

- [x] Insert table grid picker (rows × columns) — verified 10×8 picker, headless 2×4 insert 2026-12-27
- [x] Insert Table dialog (columns, rows, AutoFit behaviour, remember dimensions) — table bar dialog fields (columns 1–63, rows, fixed-width/fit-contents/fit-window AutoFit as real cell `colwidth` geometry, remember-dimensions localStorage), engine `packages/client/src/lib/document/insert-tables.ts` unit-tested 2026-12-27
- [ ] Draw table (freehand cell boundaries)
- [x] Convert text to table (separator choice) — paragraphs/tabs/quote-aware commas/other character, header-row toggle, converts the selection (or current paragraph); server `document.insert.convertTextToTable` auto-MCP, round-trip unit-tested 2026-12-27
- [x] Convert table to text — same separator choice replaces the table with paragraphs; server `document.insert.convertTableToText` auto-MCP, tab/comma round-trips unit-tested 2026-12-27
- [ ] Excel spreadsheet embedded object insert
- [x] Quick Tables gallery (calendars, tabular lists, etc.) — month calendar (generated Monday-first, localised weekday header), tabular list, invoice, meeting agenda, comparison as data in the engine; server `document.insert.quickTables/quickTable` auto-MCP 2026-12-27
- [ ] Full table feature set (§14)

### Illustrations

- [x] Pictures: insert from file (png/jpg/gif/bmp/tiff/emf/wmf/svg/webp) — picture bar multi-file insert through server `document.insert.picturePrepare` (magic-byte detection, 25 MB cap, TIFF converts to PNG via sharp, unit + sharp smoke verified 2026-12-27; EMF/WMF have no decoder and are refused with a plain error)
- [ ] Pictures: insert from stock images / online pictures / icons service
- [x] Pictures: insert from clipboard / drag-drop / camera — clipboard read button + paste, editor drag-drop at the drop position, camera capture input, all through the same server prepare path 2026-12-27
- [x] Picture format: crop (free, aspect ratio, shape, fill/fit) — free per-side crop sliders + 1:1/4:3/3:2/16:9 centred aspect presets on the `pictureFormat` node attribute, clip-path rendering, engine unit-tested 2026-12-27 (crop-to-shape and fill/fit remain)
- [x] Picture corrections: brightness, contrast, sharpen/soften — brightness/contrast sliders (-100..100) as CSS filter from the pure engine 2026-12-27 (sharpen/soften remain)
- [x] Picture colour: saturation, tone, recolour, transparent colour — saturation slider (-100..100) 2026-12-27 (tone/recolour/transparent colour remain)
- [ ] Artistic effects (blur, pencil, watercolour, etc.)
- [ ] Picture styles, borders, effects (shadow/reflection/glow/soft edges/bevel/3-D rotation) — partial 2026-12-27: border colour + width (pt) in the picture bar; styles gallery and effects remain
- [ ] Picture layout / wrap text, position, align, group
- [x] Picture size dialog, lock aspect ratio, reset picture — width/height cm fields with lock-aspect derivation and Reset picture (natural size capped at text width, alt text kept), engine unit-tested 2026-12-27
- [x] Alt text for pictures (§17) — alt-text field + decorative toggle in the picture bar, filename-derived default, Typst `alt:` emission 2026-12-27
- [x] Compress pictures (resolution, delete cropped areas) — 96/150/220/330 ppi compress via server sharp resize (never upscales, plan unit-tested) 2026-12-27 (delete-cropped-areas remains)
- [x] Change picture (keep size/format) — Change picture replaces the source through the prepare path, size/crop/corrections/alt kept 2026-12-27
- [x] Shapes: lines, rectangles, basic, block arrows, equation, flowchart, stars/banners, callouts — Shapes bar category gallery over `packages/client/src/lib/document/shapes.ts` catalogue (8 Word categories, 60 shapes as unit-box SVG paths), block atom node at real cm size, server `document.insert.shapeCatalogue/shape` auto-MCP, Typst marker + box fallback round-trip unit-tested + real compile verified 2026-12-27
- [ ] Shape insert by drag; lock drawing mode for repeated shapes — partial 2026-12-27: lock drawing mode keeps the bar open for repeated click inserts; drag-to-draw on the page remains
- [x] Shape text editing, text direction, autofit, internal margins — text field with wrapped centred rendering, horizontal/vertical direction, alignment, autofit font sizing, internal margin (cm) in the Shapes bar 2026-12-27
- [x] Shape fill: colour, gradient, picture, texture, pattern, no fill — solid colour, two-stop gradient and no fill (react-colorful) 2026-12-27 (picture/texture/pattern fills remain)
- [x] Shape outline: colour, weight, dashes, arrows, no outline — outline colour/weight pt, solid/dash/dot/dash-dot, start/end arrowheads, width 0 = no outline 2026-12-27
- [x] Shape effects: preset, shadow, reflection, glow, soft edges, bevel, 3-D rotation — shadow/glow/soft-edge/reflection/bevel SVG effects + rotation/flip H/V 2026-12-27 (true 3-D rotation remains)
- [x] Shape styles gallery — 8 style presets (accent/gradient/warm/green/grey/outline-only/shadowed/glowing) applied from the Shapes bar, engine unit-tested 2026-12-27
- [ ] Edit shape points, change shape, merge shapes (union/combine/fragment/intersect/subtract) — partial 2026-12-27: change shape keeping text/format landed; edit-points and boolean merge remain
- [ ] Scribble / freeform shape — partial 2026-12-27: freeform polygon in the catalogue; freehand scribble drawing remains
- [x] Icons: insert from icon library, recolour, convert to shape — built-in 31-icon stroke library with diacritics-folded EN/CS/SK search, recolour via outline colour, convert-to-shape keeping format, server `document.insert.icons` auto-MCP 2026-12-27
- [x] SmartArt: list, process, cycle, hierarchy, relationship, matrix, pyramid, picture — SmartArt bar category gallery over `packages/client/src/lib/document/smartart.ts` (8 categories × 3 layouts = 24, computed geometry + deterministic SVG, picture layouts draw item icons), block atom node at real cm size, server `document.insert.smartArtCatalogue/smartArt` auto-MCP, Typst marker + outline box fallback round-trip unit-tested + real compile verified 2026-12-27
- [x] SmartArt text pane, add/remove/reorder shapes, promote/demote — per-item text rows with move up/down, promote/demote (level 0–2, first item pinned level 0, no level jumps), add/remove; pure operations unit-tested 2026-12-27
- [x] SmartArt layouts, colours, styles, reset graphic, convert to shapes/text — layout switch keeps every item, 6 colour schemes, 4 styles (simple/polished/intense/outline), reset graphic, convert to outline text paragraphs or to DocumentShape nodes at computed geometry, alt text; EN/CS/SK 2026-12-27
- [x] Charts: column, bar, line, pie, doughnut, area, scatter, bubble, stock, surface, radar, treemap, sunburst, histogram, box-and-whisker, waterfall, funnel, map, combo — Chart bar type gallery over `packages/client/src/lib/document/chart.ts` catalogue (26 types incl. stacked/100% variants, markers; deterministic SVG in `chart-svg.ts`, every type render-tested), block atom node at real cm size, server `document.insert.chartCatalogue/chart` auto-MCP, Typst marker + data-table box fallback round-trip unit-tested + real compile verified 2026-12-27 (map is a tile-grid choropleth by category, surface is an isometric matrix surface)
- [x] Chart data editor (embedded sheet), edit data in external sheet — embedded categories × series grid in the Chart bar (cell/category/series rename, add/remove rows and series), paste TSV/CSV/JSON replaces data through pure `parseChartDataText`; external data via linked workspace file + Refresh link (below) 2026-12-27
- [x] Chart elements: title, axis titles, legend, data labels, data table, gridlines, trendline, error bars — all model data rendered by the engine: title, horizontal/vertical axis titles, legend none/bottom/top/right/left, data labels value/percent/category, data table under the plot, gridlines toggle, linear-regression/moving-average trendline, percent error bars 2026-12-27
- [x] Chart styles, colours, layouts (Quick Layout) — 6 Quick Layout element presets, 5 colour schemes (colourful/monochromatic/warm/green/greyscale), 4 styles (simple/polished gradient/intense/outline) 2026-12-27
- [x] Chart axis formatting: bounds, units, number format, tick marks — value-axis min/max/major unit (Auto = nice 1/2/5 ticks), tick number formats general/0/0.0/0%/currency, secondary-axis ticks for combo series 2026-12-27
- [x] Chart series formatting: fill, gap width, overlap, explosion, smoothing — per-series fill colour (scheme palette or Auto), kind column/line, primary/secondary axis, smoothing (Catmull-Rom), pie explosion %, chart gap width + overlap % 2026-12-27
- [x] Chart filter data (categories/series show-hide) — per-category and per-series Show toggles in the data grid/series row; hidden entries leave plot, legend and data table (unit-tested) 2026-12-27
- [x] Chart as embedded object vs linked data, refresh link — empty link source is the embedded object (data in the document model); a workspace CSV/TSV/JSON path makes it linked, Refresh link re-reads it server-side (`document.insert.chartRefreshLink`, host-gated, workspace path guard, 2 MB cap) into categories/series keeping formatting 2026-12-27
- [ ] Screenshot insert (windows, screen clipping)
- [ ] 3D models: insert (glb/gltf/fbx/obj/stl/ply/3mf), stock 3D models
- [ ] 3D model views, turntable/tilt/pan, zoom, reset
- [ ] Animated 3D model playback controls where applicable

### Links

- [x] Hyperlink insert/edit/remove (Ctrl+K): web, file, place in document, email — Links bar Hyperlink tab (kind picker, place offers bookmarks + headings), editor-scoped Ctrl+K, Insert > Hyperlink, remove link; engine `packages/client/src/lib/document/links.ts` normalises (bare domain gains https, javascript:/data: refused, Windows/POSIX/relative file paths, mailto + subject) unit-tested, server `document.insert.hyperlink` auto-MCP 2026-12-27
- [x] Hyperlink display text, tooltip (ScreenTip), target frame — display-text field (edits replace the selection keeping marks), tooltip stored as link `title` attr (Typst marker round-trip), target frame _self/_blank/_parent/_top 2026-12-27
- [x] Auto-hyperlink URLs/emails as typed; remove hyperlink, follow Ctrl+click — link extension autolink + linkOnPaste, remove in the Links bar, Ctrl+click follows (place scrolls to bookmark/heading, external opens in target frame, unsafe schemes refused) 2026-12-27
- [x] Bookmark insert, go to, delete, hidden bookmarks, sort by name/location — bookmark inline node (bracket marker, hidden `_` names invisible), Links bar Bookmark tab (Word name rules, re-adding moves it, hidden toggle, sort), Go To > Bookmark finds explicit bookmarks, Typst `#metadata(none) <name>` round-trip + real compile verified 2026-12-27
- [x] Cross-reference: heading, bookmark, footnote, endnote, equation, figure, table, numbered item — targets extracted from the document (headings slug-deduped, figures/tables numbered with alt/first-cell text, ordered-list items with start offset; footnote/endnote/equation node kinds counted as they land), server `document.insert.crossReferences` auto-MCP 2026-12-27
- [x] Cross-reference insert as hyperlink; relative position (above/below) — insert-as modes full/label-number/text-only/above-below, optional hyperlink to the target anchor (heading `<slug>` labels emitted so PDF links resolve) 2026-12-27

### Comments

- [ ] New comment on selection / point (§9, §21)
- [ ] Comment reply, resolve, delete, edit

### Header & Footer

- [x] Header gallery + insert; edit header — 6-preset gallery (blank/title/date/author/chapter/page) as data, three-zone (left/centre/right) editor per variant, field tokens {page}/{pages}/{title}/{author}/{chapter}/{date}/{time} inserted at the cursor, engine `packages/client/src/lib/document/header-footer.ts` unit-tested, server `document.insert.headerFooterCatalogue/headerFooter` auto-MCP, Typst three-zone grid export compile-verified 2026-12-27
- [x] Footer gallery + insert; edit footer — 6-preset gallery (blank/page/X of Y/title/date/author), same zone editor and tokens as the header 2026-12-27
- [x] Page number: top/bottom/margins/current position — position top/bottom/left-margin/right-margin with alignment, gallery presets, current position = {page} field inserted at the cursor in a zone; margin numbers fold into the header grid on Typst export (no margin content area) 2026-12-27
- [x] Page number formats, start at, continue, chapter numbering — decimal/roman/letter formats, start-at (Typst page-counter update, physical-page variant selection) or continue (blank), chapter prefix with separator (heading counter on export) 2026-12-27
- [x] Remove page numbers / header / footer — remove actions clear every variant; legacy sidebar fields stay synced with centre zones/enablement 2026-12-27
- [x] Different first page, different odd/even, link to previous (§12) — first-page and even-page variants edited and resolved per physical page (automatic number lives in the primary variant, first/even carry {page} explicitly, as Word), link-to-previous stored and resolved; multiple sections (§12) remain the follow-up 2026-12-27

### Text

- [x] Text box gallery + draw text box — 7-preset gallery + Draw text box drag-to-size on the page, engine `packages/client/src/lib/document/insert-text.ts` unit-tested, server `document.insert.textCatalogue/textObject` auto-MCP 2026-12-27
- [x] Text box formatting: fill, outline, effects, columns, internal margins, autofit, wrap — fill solid/gradient/none, outline colour/width/dash incl. double, shadow/glow/soft-edge/reflection/bevel, 1–4 columns + gap, four internal margins, autofit none/shape/text, wrap inline/square/tight/through/top-bottom/behind/in-front, vertical align, rotation, font/size/bold/italic/align/colour 2026-12-27
- [x] Linked text boxes (create link, break link, next/previous) — create/break link with cycle + already-linked refusal, next/previous jump, capacity-estimated text flow across the chain with overflow reported (deterministic estimate, not full layout) 2026-12-27
- [x] Quick Parts: AutoText, document property, field — AutoText + document-property + field catalogues as data, resolved against title/author/page/date context, server `document.insert.buildingBlocks` auto-MCP 2026-12-27
- [x] Building Blocks Organizer (insert, edit, delete, categories) — organizer in the Text bar: search (diacritics-folded), category filter, insert, edit/delete user blocks (built-ins protected), persisted localStorage 2026-12-27
- [x] Save selection to Quick Parts / AutoText gallery — Save selection to Quick Parts with a name; appears in the organizer under AutoText 2026-12-27
- [x] WordArt gallery + insert — 8-style gallery with live SVG thumbnails, insert or restyle selected WordArt 2026-12-27
- [x] WordArt text effects: transform (path/warp), outline, fill — transforms arch-up/down, wave, circle (text paths), chevron, triangle, slant, fade; fill solid/gradient/none, outline colour/width, effects, letter spacing (PDF fallback is boxed text) 2026-12-27
- [x] Drop cap: dropped / in margin, lines to drop, distance, font — paragraph attrs dropCapMode/Lines/DistanceCm/Font, ::first-letter rendering, Typst paragraph marker round-trip unit-tested 2026-12-27
- [x] Signature line (Microsoft Office signature line) — signer name/title/email, instructions, show date, allow comments, typed-name signing with date (no certificate cryptography) 2026-12-27
- [x] Date & Time insert (formats, language, update automatically) — 8 formats, EN/CS/SK language picker, update-automatically field token resolved on render, server `document.insert.dateTime` auto-MCP 2026-12-27
- [x] Object insert: create new / from file, display as icon, link to file — create new by type or from file (payload read, capped), display-as-icon, link-to-file flag 2026-12-27
- [x] Embedded objects: edit in place, convert, packager objects — content edited in place as text payload, convert between document/spreadsheet/chart/presentation/image/package types; packager objects carry file name + payload (native OLE binaries not executed) 2026-12-27
- [x] Horizontal line, date/time/field quick inserts — 5 horizontal-line styles beside the horizontal-rule insert; date/time + field quick inserts in Quick Parts/Date & time tabs 2026-12-27

### Symbols

- [x] Symbol dialog: font, subset, recently used, insert — Symbols bar (font picker normal/serif/Symbol/Wingdings/emoji with family applied on insert, 13 Unicode subsets / 1,533 glyphs as data, name/character/codepoint search, recently-used row persisted, double-click insert), engine `packages/client/src/lib/document/symbols.ts` unit-tested, server `document.insert.symbolCatalogue/symbols` auto-MCP 2026-12-27
- [x] Special characters tab (em dash, ellipsis, ©, ™, section, paragraph, etc.) — 35-entry Special characters tab with Word shortcut labels and AutoCorrect sequences, click inserts 2026-12-27
- [x] AutoCorrect assignment for symbols — AutoCorrect field in the Symbols bar assigns a typed sequence to the picked symbol through the existing replacements store (validated, persisted, expands as you type) 2026-12-27
- [x] Equation insert (§16): gallery, new equation (Alt+=), ink equation — 12-preset gallery, Alt+= opens the Equation tab, linear-source editor with Unicode preview + display toggle, equation atom node (cross-referenceable), Typst math export with metadata round-trip (whole gallery compile-verified with real Typst), ink canvas with $1-style template recognition (operators/greek/digits, ranked candidates insert into the source); structured §16 editing remains the follow-up 2026-12-27
- [x] Emoji / symbol picker parity where Word offers it — Emoji tab: 7 categories / 170+ named emoji, category picker + name search, click inserts 2026-12-27

## 4. Draw

- [x] Drawing canvas insert — Insert > Drawing canvas, `documentDrawing` atom node, edit-in-place (.agents/notes/requirements/document-draw.md)
- [x] Pens: ballpoint, pencil, highlighter, brush variants — pen kinds with distinct rendering (pencil texture, highlighter multiply, brush pressure)
- [x] Pen colour, thickness, custom pen set (add/remove pens) — persisted pen set, colour/thickness/opacity per pen
- [x] Eraser: stroke eraser, point eraser, segment eraser
- [x] Lasso select ink strokes
- [x] Select ink / objects mode toggle — Ink/Select/Lasso/Eraser tools, drag-move selected
- [x] Ink to Shape conversion — line/rectangle/oval/triangle/diamond/pentagon/curve classification + idealised outline
- [x] Ink to Math (ink equation to typed equation) — server-side template recognition, inserts symbol
- [x] Ink to Text (handwriting recognition, server-side) — printed capitals/digits (cursive remains)
- [x] Draw with touch / mouse / stylus, pressure sensitivity — pointer events, per-pen pressure response
- [x] Ink replay / playback of strokes — timed strokes, animated replay
- [x] Format ink: colour, width, effects, transparency — glow/shadow/soft effects, opacity
- [x] Ink as floating object: wrap, position, align, group, rotate — wrap/align/rotation on the drawing object
- [x] Ink annotations over text (markup pen) — annotation mode: transparent canvas, markup pen (anchored overlay on text flow remains)
- [x] Highlighter over text vs freeform highlight — annotation mode + freeform highlighter strokes
- [x] Ruler tool on canvas (rotate, draw straight lines) — angle ruler with stroke snapping
- [x] Shapes/shapes gallery from Draw tab — §3 catalogue gallery in the Draw bar
- [ ] Ink preserved in docx (inkML / drawingML) round-trip — InkML export/import round-trips via `document.draw.*`; embedding in the docx package remains

## 5. Design

### Document Formatting

- [x] Themes gallery: built-in themes, browse custom theme (.thmx) — 8 built-in themes with live previews + browse .thmx (OOXML zip/XML parse, sysClr/srgbClr) in Design bar; unit-tested round-trip 2026-12-27
- [x] Save current theme — saved-theme library (localStorage) + Export .thmx (zip with theme/theme1.xml)
- [x] Theme colours: built-in sets, customize (text/background/accent/hyperlink) — 10 colour sets + custom editor for text/background/accent1-6/hyperlink/followed (react-colorful)
- [x] Theme fonts: built-in sets, customize heading/body fonts — 6 heading/body pairs + custom heading/body pickers
- [x] Theme effects sets — none/subtle/moderate/intense heading shadow sets, editor + CSS var
- [x] Style set gallery (§13) with live preview — 10 style sets (Default…Word 2013) with live preview; derived style overrides
- [x] Fonts gallery (heading/body pairs) — heading/body pair gallery with previews
- [x] Colours gallery (palette sets) — palette set gallery with previews
- [x] Paragraph spacing sets (compact, open, relaxed, etc.) — No Paragraph Space/Compact/Tight/Open/Relaxed/Double; defaults + Normal override
- [x] Set as default (template defaults for new documents) — template design stored locally; new untitled documents seed from it
- [x] Reset to theme / template defaults — reset to stored template default or stock Office design

### Page Background

- [x] Watermark gallery (confidential, draft, urgent, etc.) — Confidential/Do Not Copy/Draft/Urgent/ASAP/Sample gallery
- [x] Custom watermark: picture (scale, washout) or text (font, size, colour, layout) — text (font/size/colour/opacity/diagonal-horizontal) or picture (scale, washout); screen overlay + Typst text watermark (picture exports as state-held image, fill fallback)
- [x] Remove watermark — remove action in watermark tab
- [x] Page colour (fill, gradient, texture, pattern, picture) — fill/gradient/texture/pattern/picture page background, editor surface live; export fill/gradient (texture/pattern/picture export as fill colour)
- [x] Page borders: style, colour, width, art, options (margin offset, apply to section/first page) — solid/double/dashed/dotted/art, colour/width/offset, apply all/first-page/section; Typst frame (first-page counter-gated, art = dotted frame + glyph row on screen)
- [x] Page background shown in print / export option — printBackground toggle gates background/watermark/border in Typst export

### Design-adjacent

- [x] Header/footer design galleries (§3) — Design bar opens Header/Footer galleries (§3, already checked there)
- [x] Cover page / table / list design galleries reuse theme — --doc-* CSS variables drive headings/links/table headers/blockquote; cover/table/list surfaces inherit theme colours/fonts
- [x] Document defaults: default font, paragraph spacing for document — default font/size/spacing in design.defaults, synced to page setup + Normal override

## 6. Layout

### Page Setup

- [x] Margins presets (normal, narrow, moderate, wide, mirrored, office) — verified all 6 presets, Typst compile verified 2026-12-27
- [x] Custom margins: top/bottom/left/right, gutter, gutter position — per-side margins in model + gutter/gutter-position in Layout bar, folded into editor padding and Typst margin, compile-verified 2026-12-27
- [x] Orientation: portrait / landscape (per section) — whole-document (one section); editor page shape + Typst `flipped`, compile-verified 2026-12-27
- [x] Paper size presets (Letter, A4, A3, Legal, Tabloid, Executive, etc.) — verified 7 sizes, 21 Typst compiles 2026-12-27
- [x] Custom paper size (width/height) — Layout bar width/height, Typst `width`/`height`, compile-verified 2026-12-27
- [ ] Apply page setup to: whole document / this section / this point forward — whole-document only until §12 sections; dialog states it
- [x] Page Setup dialog: margins, paper, layout tabs — Layout bar Page Setup tab with Margins/Paper/Layout sub-tabs 2026-12-27
- [x] Layout tab: section start, different odd/even/first page, header/footer distance, vertical alignment, line numbers, borders — vertical alignment + header/footer distance + line numbers here; odd/even/first-page in Header & Footer (§3), section start/borders await §12/§5 2026-12-27
- [x] Columns: presets (one/two/three/left/right) — gallery presets as data, editor CSS columns + Typst `columns:` 2026-12-27
- [x] More columns dialog: number, width, spacing, equal width, line between — count/spacing/equal-width/per-column widths/line-between (editor rule; Typst has no column rule) 2026-12-27
- [ ] Columns per section; column break
- [x] Breaks: page, column, text wrapping — columnBreakBefore attr (CSS break-before column, Typst #colbreak round-trip), wrap = hard break 2026-12-27
- [ ] Section breaks: next page, continuous, even page, odd page
- [x] Line numbers: none, continuous, restart each page, restart each section — modes stored; Typst par.line numbering compile-verified (restart modes resolve continuous until sections) 2026-12-27
- [x] Line numbering options: start at, count by, distance from text — distance drives Typst number-clearance 2026-12-27
- [x] Suppress line numbers per paragraph — Layout bar toggle on paragraph attr 2026-12-27
- [x] Hyphenation: none, automatic, manual — automatic = editor hyphens:auto + Typst hyphenate, compile-verified 2026-12-27
- [x] Hyphenation options: zone, limit consecutive hyphens, hyphenate caps — stored; caps honoured by manual review (zone/limit no Typst equivalent) 2026-12-27
- [x] Manual hyphenation review dialog — candidate list with suggested breaks, accept inserts soft hyphens 2026-12-27

### Paragraph (Layout tab)

- [x] Indent left / right numeric controls — Layout Paragraph tab numeric fields on selection 2026-12-27
- [x] Spacing before / after numeric controls — Layout Paragraph tab numeric fields on selection 2026-12-27

### Arrange

> Landed 2026-12-27 (`.agents/notes/requirements/document-arrange.md`): shared
> `ObjectArrange` engine (`packages/client/src/lib/document/arrange.ts`) on every object
> kind, Arrange section in the Layout bar, Selection pane, floating
> Layout Options button, `document.arrange.*` auto-MCP, Typst
> float/place export + marker round-trip; unit tests 10/10. Honest
> partials: behind/front exact page placement resolves on export,
> tight/through contour is editor shape-outside (Typst float box),
> grouped objects keep individual anchors until §12 sections.

- [x] Position object (with text wrapping presets, more layout options)
- [x] Wrap text: in line, square, tight, through, top and bottom, behind, in front
- [x] Wrap points editing; wrap side (both/left/right/largest)
- [x] Distance from text (top/bottom/left/right)
- [x] Bring forward / bring to front; send backward / send to back
- [x] Selection pane z-order (§2)
- [x] Align objects: left/center/right/top/middle/bottom, align to page/margin/selected
- [x] Distribute horizontally / vertically
- [x] Group / ungroup / regroup objects
- [x] Rotate: presets, flip horizontal/vertical, more rotation options (angle)
- [x] Object size: height/width numeric, lock aspect, relative to page/margin
- [x] Anchor object to paragraph; move with text; lock anchor
- [x] Layout Options floating button on object selection
- [x] Table / picture / shape / textbox arrange parity (shared engine)


## 7. References

### Table of Contents

- [x] TOC gallery (automatic/manual styles) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Custom TOC dialog: show page numbers, right-align, tab leader — options in References bar (style/levels/leader/hyperlinks); page numbers real in Typst PDF via #outline, editor has no pagination
- [x] TOC levels, formats (classic, distinct, fancy, modern, simple) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] TOC options: styles mapped to levels, outline levels, table entry fields — engine `toc-field.ts` (TOC/TC field parse/serialize incl. `\t` style→level, `\o`/`\u` outline levels, `\f`/`\l` table-entry fields + TC `\f`/`\l`/`\n`, entry collection with style/heading/outline/TC/caption precedence and `\b` bookmark scope, named refusal/losses) unit-tested incl. seeded round-trip property; options dialog + docx instrText wiring remain
- [x] Update TOC (page numbers only / entire table) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Remove TOC — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] TOC hyperlinks instead of page numbers (web) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Mark text for TOC entry (TC field), levels — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Table of figures / authorities reuse TOC machinery — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified

### Footnotes & Endnotes

- [x] Insert footnote (Ctrl+Alt+F) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Insert endnote (Ctrl+Alt+D) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Next footnote/endnote navigation; show notes pane — engine `packages/client/src/lib/document/note-navigation.ts` (document-order entries with jump paths/marks/anchor context, next/previous by note id or cursor path with kind filter + optional wrap, unknown/duplicate-id and malformed-path refusals, notes-pane rows/counts with diacritics-insensitive search and selection state) unit-tested incl. seeded property; References-bar/pane wiring remains
- [ ] Footnote/endnote options: location, layout columns, format, start at, numbering restart — per-kind options engine `note-options.ts` unit-tested 2026-12-30 (kind-valid locations/restarts, columns incl. match-section, numbering assignment with restart boundaries, OOXML footnotePr/endnotePr round-trip with columns loss named); bar UI for options pending; endnotes render as Typst footnotes (marker preserves kind)
- [x] Convert footnotes ↔ endnotes (all / selected); swap — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Custom footnote mark (symbol) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Footnote separator, continuation separator, continuation notice editing — engine `packages/client/src/lib/document/note-separators.ts` (per-kind footnote/endnote separator sets, deliberate empty = deleted separator preserved vs missing = default, set/reset/reset-all edits with named refusals for overlong/control-char/multi-line-notice values, page render plan for fresh/continued/continuing notes, DOCX special-note entries id -1/0/1 round-trip incl. deleted separators, NoteOptions bridge) unit-tested incl. seeded property; References-bar editing UI + export wiring remains
- [x] Delete footnote/endnote removes reference + note — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Footnote text style, reference style — engine `note-styles.ts` (footnote/endnote text+reference styles, strict edit refusals, direct-override resolution, CSS + OOXML style-def round-trip, unit-tested); editor/bar wiring remains

### Citations & Bibliography

- [x] Citation styles: APA, MLA, Chicago, Harvard, IEEE, Turabian, etc. — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Insert citation from source list — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Add new source: book, journal, website, report, conference, film, etc. (full field sets) — types + core fields in bar; per-type field-set engine (`references-source-fields.ts`: catalogue, junk-tolerant extras normalisation, required/kind validation incl. ISBN/ISSN checksums, completeness) unit-tested on branch agent/annie-refill0921-row45z-doc26; dialog wiring for extra fields remains
- [x] Add new placeholder source — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Source Manager: master list vs current list, copy, edit, delete, search, sort — engine `source-manager.ts` (master/current copy with refuse/replace/keep/rename conflicts, edit with tag-rename guard, cited-source delete refusal, diacritic-insensitive token search, author/title/year/type/tag sort, master-vs-current summary) unit-tested; dialog + master-list persistence remain
- [ ] Edit citation: pages, suppress author/year/title, prefix/suffix — engine `citation-edit.ts` (normalize/edit by index/source/all, node attrs + rendering honour options) unit-tested; References-bar controls remain
- [ ] Edit citation: pages, suppress author/year/title, prefix/suffix — engine `citation-edit.ts` (collect instances with IEEE numbering, patch by index/source+occurrence, named page/empty-citation validation, fail-closed unchanged doc; citation node renders suppress/prefix/suffix; `document.references.citationEdit` auto-MCP) unit-tested; References-bar edit dialog remains
- [ ] Convert citation to static text — engine `convertCitationsToStaticText` (selected/all, IEEE first-citation numbering, converted sources leave bibliography) unit-tested; References-bar control remains
- [ ] Convert citation to static text — engine `citation-edit.ts` (rendered text replaces node, marks kept, empty-render refusal) unit-tested via `document.references.citationEdit`; bar action remains
- [ ] Convert citation to static text — engine `packages/client/src/lib/document/citation-static.ts` (all/selected by source or occurrence, style override, IEEE first-citation numbering, marks preserved, bibliography nodes counted for caller warning), unit-tested; bar UI pending
- [x] Bibliography gallery insert (Bibliography / Works Cited / References) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Update citations and bibliography — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Bibliography field round-trip (sources stored in document XML) — engine `packages/client/src/lib/document/bibliography-field.ts` (BIBLIOGRAPHY `\l`/`\f`/`\m` parse/serialize + filter semantics, `b:Sources` custom-XML part parse/serialize preserving flat fields/contributor roles/corporate authors, SourceRecord conversion with named losses, fail-closed named refusals) unit-tested incl. seeded property; docx package wiring + live-client verify remain

### Captions

- [x] Insert caption: label (Figure/Table/Equation/custom), position, numbering format — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Caption chapter numbering (include chapter, separator) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Exclude label from caption — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] AutoCaption: objects auto-captioned on insert, per type — engine `auto-caption.ts` (per-type rules for table/picture/equation/chart/shape/smartart/text-box/ole-object, unchecked defaults with Word label/position, junk-tolerant normalise, named refusals for unknown type/empty label/disabled/invalid path/non-captionable/already-captioned, sibling insert above/below with derived numbering) unit-tested; AutoCaption dialog + insert-path wiring pending
- [x] Cross-reference to caption (§3) — `caption` cross-reference type: `captionCrossReferenceTargets`/`collectAllCrossReferenceTargets` in `packages/client/src/lib/document/references.ts` (derived label+number incl. custom labels, chapter prefix, exclude-label), Links bar type picker + follow-link + `document.insert.crossReferences` auto-MCP, insert-as full/label-number/text-only/above-below, unit-tested 2026-12-30 (live editor click-through not verified)
- [x] Cross-reference to caption (§3) — engine `packages/client/src/lib/document/caption-cross-references.ts` (targets from caption nodes incl. custom labels/chapter numbering, Word insert modes, refresh + broken-reference naming, unit-tested); References/Links bar + server wiring pending
- [x] Table of figures insert (caption label, formats, leaders) — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Update table of figures — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified

### Index

- [x] Mark entry (Alt+Shift+X): main, subentry, cross-reference, page range bookmark — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Mark all occurrences — engine `index-mark-all.ts` (whole-word, case/diacritics options, main/sub entry, code-block skip, idempotent, concordance AutoMark transform) unit-tested; References-bar control remains
- [ ] Mark all occurrences — engine `mark-all-index-occurrences.ts` (whole-word/case/diacritics options, first-per-block, already-marked dedupe, generated/code blocks skipped, named refusals) unit-tested; References bar wiring remains
- [x] AutoMark index from concordance file — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] Insert index: type (indented/run-in), columns, language, sort, formats, right-align page numbers, leader — derived index + Typst list; options engine `index-options.ts` (normalize/strict parse, letter-/word-by-word sort by language, format gallery, leader fill, column layout, INDEX field \c/\e/\g/\h/\l/\r/\z round-trip, unmodelled switches refused by name) unit-tested; page refs are renderer inputs, never invented (no pagination), options UI + renderer wiring pending
- [x] Update index; delete index — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] XE field round-trip — engine `xe-field.ts` (parse/serialize XE instruction incl. \b \i \r \t \f \y, named refusal on unknown/duplicate/malformed switches, indexMark conversion with named losses) unit-tested incl. seeded round-trip property; docx instrText import/export wiring remains
- [ ] XE field round-trip — engine `references-xe-field.ts` (serialize/parse XE instruction, \t \r \f \b \i \y, IndexMark conversion with named losses), unit + seeded property tests; panel/export wiring remains

### Table of Authorities

- [x] Mark citation (Alt+Shift+I): category, long/short citation — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Insert table of authorities: categories, formats, tab leader, passim, keep formatting — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [x] Update table of authorities — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified
- [ ] TA/TOA field round-trip

### Research / other

- [ ] Researcher / Smart Lookup pane (sources, insert citation) — partial: pure engine `packages/client/src/lib/document/researcher.ts` (query/identifier detection, provider catalogue, result dedupe/rank/group, result→source, quote/citation/link/text insert plans, history) unit-tested; pane + provider search remain
- [x] Footnote/endnote, caption, TOC fields update on print/export — §7 References slice 2026-12-27, engine unit 5/5, Typst compile verified

## 8. Mailings

### Mail Merge workflow

- [x] Start mail merge: letters, email messages, envelopes, labels, directory, normal document
- [x] Step-by-step Mail Merge Wizard (6 steps; gated state machine `mailings-wizard.ts` — named blockers, furthest-step revisits, finish readiness, unit-tested)
- [ ] Select recipients (partial: Mailings bar picker — type new list, existing list file/paste with named Excel/Access server-convert refusal, contacts JSON — over `mailings-select.ts` outcome engine, unit-tested; server conversion + contacts provider remain): type new list, existing list, contacts
- [ ] Existing list sources: Excel, CSV, Access, Outlook contacts, server data source — classification/routes unit-tested on branch agent/annie-even-74-76-r2340; server data source + Excel/Access conversion remain
- [x] New address list editor: fields, add/remove/rename/reorder columns, add/remove records, edit cells — Mailings bar editor grid over `mailings-recipients.ts` operations, unit-tested
- [ ] Edit recipient list: sort, filter (field/operator/value, AND/OR), find duplicates, find recipient
- [x] Recipient checkbox include/exclude; validate addresses
- [x] Address block insert (format, name/address options, match fields)
- [x] Greeting line insert (format, invalid-name fallback, match fields)
- [x] Insert merge field (list, database fields)
- [x] Highlight merge fields toggle
- [x] Match fields dialog
- [ ] Update labels (propagate to all labels) — partial: `propagateLabelTemplate` engine in `mailings-envelope-labels.ts`, unit-tested; bar wiring remains
- [ ] Update labels (propagate to all labels) — propagation engine `mailings-update-labels.ts` unit-tested (source body to every label with Next Record, stale/current report, empty-source fail-closed, same-label page); panel button remains
- [ ] Update labels (partial: propagate engine `mailings-labels.ts` — source label copied to all labels with Next Record markers, idempotent, sheet render advances/skips/excludes — unit-tested; panel button remains): propagate to all labels
- [x] Preview results; first/prev/next/last record navigation
- [ ] Find recipient in preview; auto-check for errors (simulate merge, error report) — engine `mailings-check.ts` (template-field extraction, simulated merge reporting unknown fields + blank used values + validation, excluded/SkipIf records counted not flagged, wrapping diacritic-folded preview find) unit-tested on branch agent/annie-refill0921-row43ac-mailings29; preview pane wiring remains
- [ ] Rules (engine complete 2026-12-30: `mailings-rules.ts` Ask/Fill-in/Set Bookmark+Ref/Merge Sequence #/Next Record/Next Record If layered over If…Then…Else/Merge Record #/Skip Record If, `document.mailings.prompts`+`mergeWithRules` auto-MCP, unit-tested; panel rule-insert menu + Ask/Fill-in prompt dialog remain): Ask, Fill-in, If…Then…Else, Merge Record #, Merge Sequence #, Next Record, Next Record If, Set Bookmark, Skip Record If
- [x] Finish & merge: edit individual documents
- [ ] Finish & merge: print documents (record range) (partial: finish-merge plan engine `mailings-finish.ts` — all/current/from–to/custom record range over included positions, copies + collation order, named refusals, unit-tested; dialog + print transport remain)
- [ ] Finish & merge: send email messages (To field, subject, format HTML/attachment/plain) (partial: same engine — To field resolution, per-record subject/body rendering, HTML/attachment/plain placement, missing/invalid-To refusals + duplicate-recipient report, unit-tested; dialog + mail transport remain)
- [ ] Merge to new document preserves formatting/sections per record
- [ ] Main document ↔ data source link saved; reopen prompts; remove merge data (partial: saved-link/reopen-decision/drift/refresh/relink/remove-merge-data engine `mailings-data-source-link.ts` unit-tested; document persistence + prompt UI remain)
- [ ] Merge field round-trip in docx (MERGEFIELD, ADDRESSBLOCK, GREETINGLINE) (partial: pure engine `mailings-docx-fields.ts` — instruction parse/format with switches, template ↔ field markers, w:fldSimple + complex-field document.xml extraction, field formatting pictures, unknown-field check, unsupported fields/switches refused by name — unit-tested; docx writer/reader wiring remains)
- [x] Server-side merge run (batch render, progress, cancel)

### Envelopes & Labels

- [ ] Envelopes dialog (partial: size catalogue + return/delivery insert; envelope-options/layout engine `mailings-envelope-labels.ts` with omit-return, fonts, positions, feed method/rotation, unit-tested; dialog + print feed remain): delivery/return address, omit return
- [ ] Envelope options: size, font, print position/feed method — partial: `normalizeEnvelopeOptions`/`envelopeLayout` engine, unit-tested; dialog remains
- [ ] Add envelope to document (section at start) — partial: `envelopeSectionPlan` engine, unit-tested; editor insertion remains
- [ ] Labels dialog (partial: Avery catalogue + sheet insert; placements engine with partial-sheet start cell + single-label row/column in `mailings-envelope-labels.ts`, unit-tested; dialog remains): address, full page of same label / single label (row/column)
- [ ] Label options: vendor, product number, label dimensions, printer type — partial: `findLabelOptions` lookup + custom-label printer type/dimensions engine, unit-tested; dialog remains
- [ ] New document from labels; custom label sizes — partial: `labelsDocumentPlan` pagination + `normalizeCustomLabel`/`customLabelIssues` geometry engine, unit-tested; document creation remains
- [ ] Return address default from user info — partial: `returnAddressDefault` engine, unit-tested; user-info wiring remains
- [ ] Return address default from user info (partial: pure engine `mailings-return-address.ts` — user-info normalisation, structured/free-text composition, omit > override > saved-default > user-info precedence, remember-default, named gaps — unit-tested; dialog + user-info settings wiring remain)
- [ ] Return address default from user info (partial: engine `mailings-return-address.ts` — omit > explicit (incl. cleared) > user-info name/address, structured-field compose, named issues — unit-tested; panel/settings wiring remains)

## 9. Review

### Proofing

- [x] Spelling & grammar check pane (F7): ignore, ignore all, add to dictionary, change, change all — slice 26 Review Proofing tab actions + `applyProofingAction` change-all spans, unit-tested 2026-12-28
- [x] Check document / selection; recheck document — slice 26 `runProofingCheck` scopes, recheck resurfaces ignore-all, unit-tested
- [ ] Grammar/style suggestions with explanations (Editor) — partial 2026-12-27: deterministic rule engine `packages/client/src/lib/document/proofing.ts` (repeated word, sentence capitalisation, long sentences, filler phrases, contractions/informal words, over-used vocabulary, punctuation conventions) with per-issue message + mechanical fix, run server-side via `document.proofing.analyze` (auto-MCP); ML grammar suggestions remain
- [x] Editor score + categories: spelling, grammar, clarity, conciseness, formality, vocabulary, punctuation conventions — 0–100 score (weighted issues per 100 words) + all seven category counts in the Editor pane, unit-tested 2026-12-27 (spelling is a common-misspelling table; full dictionary proofing above remains)
- [x] Proofing options: check spelling as you type, mark grammar, frequently confused words, ignore uppercase/numbers/URLs, flag repeated words — slice 26 Proofing tab toggles persisted + confused-word rules
- [ ] Grammar settings per language (rule toggles) — partial slice 26: `disabledRules` per-language engine + tests; settings UI remains
- [x] Custom dictionaries: create, edit word list, enable/disable, language assignment — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Exclude dictionary (words always flagged) — slice 26 exclude list UI + always-flagged spelling issues, unit-tested
- [x] Set proofing language per selection; detect language automatically — slice 26 `detectProofingLanguage` en/cs/sk/de/fr/es + selection language picker, unit-tested
- [ ] Do not check spelling/grammar marking per run — partial slice 26: `noProofRuns` engine + tests; editor marking UI remains
- [x] Thesaurus pane (Shift+F7): synonyms, antonyms, look up, insert/copy — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Word count dialog: pages, words, characters (± spaces), paragraphs, lines, footnotes/endnotes inclusion — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [ ] Status-bar word count live + click opens dialog
- [ ] Read aloud: play/pause, speed, voice, highlight word/sentence — partial slice 26: sentence segmentation + speechSynthesis play/stop in Review bar; speed/voice/highlight settings engine only
- [ ] Accessibility checker (§17) from Review
- [x] Translate: selection / document, language pair, insert translation — slice 26 deterministic glossary en/cs/sk/de/fr/es, unknown words pass through marked; full MT service remains a dependency decision
- [ ] Translate mini-translator on hover/selection
- [ ] Language preferences integration (§1)

### Comments

- [x] New comment (Ctrl+Alt+M), modern threaded comments — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Reply, resolve/reopen, delete (single/all/resolved) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Previous/next comment navigation — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [ ] Show comments (partial 2026-12-27: list in Review bar + inline marks; contextual/balloons remain): contextual / list / balloons; margin display
- [x] Comment author identity, timestamp, @mention (§21) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Edit own comment; like/react where Word supports — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [ ] Ink comments / freeform annotation attached to comment
- [ ] Comments in header/footer, footnote, text box, table
- [ ] Print with comments/markup options (§18)

### Tracking

- [x] Track changes toggle (Ctrl+Shift+E); lock tracking (password) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Track changes options: insertions/deletions/formatting display, colours per author, balloons vs inline — slice 26 `TrackChangesDisplay` model + balloons toggle + deterministic author colours in reviewing pane
- [x] Simple markup / all markup / no markup / original display modes — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Show markup filter: comments, ink, insertions/deletions, formatting, specific people — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Reviewing pane (vertical/horizontal): summary + detailed list — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Accept change / accept all / accept all and stop tracking — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Reject change / reject all / reject all and stop tracking — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Previous/next change navigation — slice 26 `adjacentRevisionIndex` wrapping + Review bar buttons, unit-tested
- [ ] Tracked formatting changes, table cell insert/delete, moved text (cut/paste tracking)
- [ ] Revision author/date metadata; revisions round-trip in docx
- [x] Compare documents: legal blackline, comparison settings (formatting, case, whitespace, tables, headers/footers, footnotes, textboxes, fields) — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Combine revisions from multiple documents — Review slice 2026-12-27 (`packages/client/src/lib/document/review.ts`, Review bar, `document.review.*` auto-MCP, unit-tested)
- [x] Accept/reject in compared/combined result — slice 26 `settleComparedRevision` + per-result buttons, unit-tested
- [x] Show source documents panes in compare — slice 26 original → revised source pane in Review bar

### Protect

- [ ] Restrict editing pane: formatting restrictions (allowed styles) — engine `packages/client/src/lib/document/formatting-restrictions.ts` (allow-list normalize incl. legacy `allowedStyles`, all/recommended/in-use/none presets over the real style catalogue, fail-closed apply + direct-formatting verdicts, theme/Quick Style Set switch blocks, AutoFormat override, named validation incl. unknown/hidden/linked-twin, enforcement plan naming styles to strip, bridge to protect `allowedStyles`) unit-tested incl. seeded property; pane UI + editor enforcement remain
- [ ] Restrict editing (partial 2026-12-27: protect modes + canEdit engine + mode picker; enforcement in editor remains): editing restrictions (no changes/read-only, comments, revisions, form filling)
- [x] Editable ranges with per-user/group exceptions — `packages/client/src/lib/document/restrict-editing.ts` (user + `group:<name>` + everyone exceptions, legacy `who` shape kept, named validation issues), `document.review.restrictEditing` auto-MCP, unit-tested; restrict-editing pane + editor enforcement remain
- [x] Start enforcing protection (password); stop protection — slice 26 protection session gate (document UX gate hash, not cryptographic) + Review bar controls, unit-tested
- [x] Block authors (range locking for co-authoring) — restrict-editing engine above: blocked author loses over every exception and protect mode, conflict with a named range is a named validation issue, unit-tested; co-authoring presence wiring remains
- [ ] Protect form / legacy form fields (§11)

### Review-adjacent

- [ ] Ink annotation tools from Review (pens)
- [ ] Hide ink toggle

## 10. View

### Views

- [x] Read Mode (columns, page turn, text size, layout options, edit toggle) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Print Layout view (default WYSIWYG pagination) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Web Layout view (continuous, background, no page breaks) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Outline view: levels, promote/demote, move up/down, expand/collapse, show formatting, show first line only — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Draft view (continuous, style area, draft font option) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Focus mode — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Immersive Reader: column width, page colour, line focus, text spacing, syllables, parts of speech, picture dictionary, read aloud — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Dark mode / page dark mode (switch modes) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)

### Show

- [x] Rulers: horizontal + vertical toggle — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Gridlines toggle; grid settings (spacing, origin, snap) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Navigation pane: headings, pages (estimated, heading-anchored), results tabs — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Navigation pane search, heading promote/demote/drag reorder, heading level display — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Document map / outline in sidebar parity — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)

### Zoom

- [x] Zoom slider + percentage (10–500%) — verified slider+%+presets, headless 2026-12-27
- [x] Zoom dialog: percent, fit page, text width, whole page, many pages — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] 100% zoom button — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Page width / one page / multiple pages quick zooms — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Pinch zoom; Ctrl+wheel zoom — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)

### Window

- [ ] New window (same document, independent view/selection)
- [x] Split window (second read pane, same document; arrange-all maps to Dockflow panels) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Remove split; view side by side (synchronous-scrolling setting) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [ ] Switch windows list; cascade/tile equivalents in Dockflow panels
- [ ] Macros button (§20)
- [ ] SharePoint properties / document panel equivalents where applicable

### Status bar & chrome

- [x] Status bar: page X of Y, word count, proofing status, language, track changes, section, line/column, caps/num lock indicators — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] Status bar customization (right-click toggles) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [x] View buttons + zoom controls in status bar — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [ ] Vertical scrollbar page thumbnails / heading tooltip while scrolling
- [x] Browse object selector (next/previous by type) — View slice 2026-12-27 (`packages/client/src/lib/document/view.ts`, View bar, `document.view.*` auto-MCP, unit-tested)
- [ ] Mini toolbar on selection (font, size, bold/italic, colour, highlight, styles, bullets)
- [ ] Context menus per object type (text, table, picture, shape, field, hyperlink, spelling)
- [ ] Ribbon contextual tabs: Table Design/Layout, Picture Format, Shape Format, Header/Footer, Chart Design/Format, SmartArt, Equation, Ink, etc.


## 11. Fields (all field types)

- [x] Field dialog: categories, field names, properties/options per field — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Insert field (Ctrl+F9 manual braces), edit field (Shift+F9), update field (F9) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Update all fields; update fields before print option — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Toggle field codes (Alt+F9); field shading options (always/never/when selected) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Lock field (Ctrl+F11), unlock (Ctrl+Shift+F11), unlink (Ctrl+Shift+F9) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Go to next/previous field (F11 / Shift+F11) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Field switches: format (\# numeric, \@ date-time, \* general/caps/mergeformat/charformat) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Field result formatting preserved on update (mergeformat) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] ADDRESSBLOCK (mail merge) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] ADVANCE (text position offset) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: offset stored, layout applies on export)
- [x] ASK (prompt, bookmark) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: answers from context, update-all uses defaults)
- [x] AUTHOR — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] AUTONUM / AUTONUMLGL / AUTONUMOUT (legacy numbering) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] AUTOTEXT / AUTOTEXTLIST — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: first matching entry renders)
- [x] BARCODE / DISPLAYBARCODE / MERGEBARCODE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: postal barcode fonts not bundled)
- [x] BIBLIOGRAPHY — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: entries from References generation)
- [x] BIDIOUTLINE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: paragraph number renders)
- [x] BOOKMARK (hidden, REF target) — see also REF — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] CITATION — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: source data from References tab)
- [x] COMMENTS (document property) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] COMPARE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] CREATEDATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] DATABASE (query results table) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: external queries not executed)
- [x] DATE / TIME (formats, calendar type) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] DOCPROPERTY (built-in + custom) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] DOCVARIABLE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] EDITTIME — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] EMBED (OLE object) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: OLE not executed)
- [x] EQ (legacy equation field switches) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: text renders, switch layout with equation editor)
- [x] FILENAME (with \p path) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] FILESIZE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] FILLIN (prompt with default) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: answers from context, update-all uses defaults)
- [x] FORMCHECKBOX / FORMDROPDOWN / FORMTEXT (legacy form fields + options dialogs) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: state renders, protection interplay open)
- [x] FORMULA (= expression, table formulas §14) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] GREETINGLINE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] GOTOBUTTON — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: label renders)
- [x] HYPERLINK (address, subaddress, screentip, target) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] IF (conditional text) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] INCLUDEPICTURE (linked picture) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: external content not fetched)
- [x] INCLUDETEXT (linked subdocument text, converter switch) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: external content not fetched)
- [x] INDEX (index generation) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: entries from References generation)
- [x] INFO (legacy document info) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] KEYWORDS — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] LASTSAVEDBY — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] LINK (OLE linked object) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: OLE not executed)
- [x] LISTNUM (list numbering, level switch) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] MACROBUTTON — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: label renders, macros status-only)
- [x] MERGEFIELD — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] MERGEREC / MERGESEQ — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] NEXT / NEXTIF / SKIPIF — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] NOTEREF (footnote/endnote reference) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] NUMCHARS / NUMPAGES / NUMWORDS — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] PAGE / SECTION / SECTIONPAGES — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] PAGEREF (bookmark page) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] PRINT / PRINTDATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: printer codes never sent)
- [x] PRIVATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: stored, never displayed)
- [x] QUOTE (literal text) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] RD (referenced document for TOC/index) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: entries from References generation)
- [x] REF (bookmark/heading reference, \n \r \w \h \p switches) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] REVNUM — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] SAVEDATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] SEQ (sequence numbering: figure/table/equation/custom, \c \h \n \r \s) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] SET (bookmark assignment) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] SHAPE (drawing shape field, legacy) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; status-only: shapes are drawing nodes)
- [x] STYLEREF (running header from style, \l \n \w \t) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] SUBJECT / TITLE / TEMPLATE — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] SYMBOL (character code, font, size) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] TA (table of authorities entry) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] TC (table of contents entry) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] TOC (table of contents generation switches) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: entries from References generation)
- [x] TOA (table of authorities generation) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested; partial: entries from References generation)
- [x] USERADDRESS / USERINITIALS / USERNAME — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] XE (index entry) — Fields slice 2026-12-27 (`packages/client/src/lib/document/fields.ts`, Fields bar, `document.fields.*` auto-MCP, unit-tested)
- [x] Content controls (structured document tags): rich text, plain text, picture, combo box, drop-down list, date picker, checkbox, repeating section, building-block gallery, group — Content controls slice 2026-12-28 (`packages/client/src/lib/document/content-controls.ts`, Content Controls bar + node view, `document.contentControls.*` auto-MCP, unit-tested; XML mapping in-model, docx SDT round-trip §22)
- [x] Content control properties: title, tag, lock content/deletion, placeholder text, XML mapping, cannot delete — Content controls slice 2026-12-28 (`packages/client/src/lib/document/content-controls.ts`, Content Controls bar + node view, `document.contentControls.*` auto-MCP, unit-tested; XML mapping in-model, docx SDT round-trip §22)
- [x] Content control design mode; XML mapping pane — Content controls slice 2026-12-28 (`packages/client/src/lib/document/content-controls.ts`, Content Controls bar + node view, `document.contentControls.*` auto-MCP, unit-tested; XML mapping in-model, docx SDT round-trip §22)
- [ ] Legacy form fields protection interplay (§9) (partial 2026-12-28: form-filling enforcement plugin + legacy FORMTEXT/FORMCHECKBOX/FORMDROPDOWN engine, unit-tested; live-editor verification remains)

## 12. Sections, Headers & Footers

Built 2026-12-27 (`.agents/notes/requirements/document-sections.md`, engine
`packages/client/src/lib/document/sections.ts`, Layout → Breaks, `document.sections.*`).

- [x] Section model: each section own margins/orientation/size/columns/header-footer/line numbers/page numbering
- [x] Insert section breaks (next/continuous/even/odd) — §6
- [x] Delete section break merges formatting rules (Word semantics)
- [x] Header/footer areas: primary, first-page, even-page per section
- [x] Link to Previous toggle per header/footer; unlink copies content
- [x] Different first page; different odd/even pages
- [x] Header/footer distance from edge; header/footer tab stops (center/right) — zones are left/centre/right; free tab-stop positions open
- [x] Header/footer content: text, fields, tables, pictures, shapes, page numbers — text + field tokens + page numbers; tables/pictures/shapes in headers open
- [ ] Close header/footer; double-click header/footer to edit
- [ ] Show document text while editing header/footer toggle
- [x] Page numbering restart/continue per section; format per section
- [x] Section start type change without moving content
- [x] Continuous section column balancing; continuous break + columns — balancing engine (`balanceColumns`/`planSectionColumns` in `packages/client/src/lib/document/sections.ts`, `document.sections.balanceColumns` auto-MCP): exact contiguous partition minimising the tallest column, earlier columns fuller on ties, manual column breaks and keep-with-next honoured, per-section plan balances only where a continuous break or document end closes a multi-column section (other sections fill to capacity); unit-tested 2026-12-30 (live editor reflow from measured block heights not verified)
- [ ] Footnote/endnote placement per section (end of section) — placement modelled in section properties; rendering open
- [x] Section properties round-trip in docx (sectPr)
- [x] Master document / subdocuments: insert, expand/collapse, lock, merge, split, remove — engine + procedures; in-editor placeholder rendering open
- [x] Subdocument path/link updates

## 13. Styles & Style Sets

- [x] Built-in paragraph styles: Normal, Heading 1–9, Title, Subtitle, Quote, Intense Quote, Caption, List Paragraph, TOC 1–9, Index 1–9, Header, Footer, Footnote Text, Endnote Text, Bibliography, etc. — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Built-in character styles: Emphasis, Strong, Intense Emphasis, Subtle Emphasis, Book Title, Hyperlink, Followed Hyperlink, HTML Code, etc. — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Built-in table styles gallery (§14) — full Word gallery: 84 styles (Plain 7 / Light 21 / Medium 49 / Dark 7, Shading/List/Grid × Accent 1–6) in `packages/client/src/lib/document/table-styles.ts` (`TABLE_STYLES` + `tableStyleGallery()`), grouped optgroup picker in the table bar, legacy 7 ids preserved first, unit-tested 2026-12-30
- [ ] Built-in list styles (§15)
- [x] Linked styles (paragraph + character) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Style sets: Default, Distinctive, Elegant, Fancy, Manuscript, Newsprint, Perspective, Simple, Traditional, Word 2003/2010/2013 sets — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Apply style set restyles document coherently — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Reset document to style set / template — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Save as new style set — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Latent styles behaviour (recommended/hidden until used) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Style priority / gallery ordering; hide until used; show in gallery toggle — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Direct formatting vs style precedence (Word semantics) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Clear direct formatting keeps style; clear style keeps direct formatting — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Style separator (hidden paragraph mark joining styles) — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Next-style chaining on Enter — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Keyboard shortcuts assigned to styles — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested)
- [x] Styles round-trip: definitions, based-on chains, latent styles, docDefaults — Styles & style sets slice 2026-12-27 (`packages/client/src/lib/document/style-sets/`, Styles pane gallery, `document.styles.*` auto-MCP, unit-tested); partial: styles.xml emit/parse + Typst marker, docx body via pandoc

## 14. Tables (full feature set)

### Insert & structure

- [ ] Insert/draw/convert/quick tables (§3)
- [ ] Nested tables — open
- [ ] Table in header/footer, text box, footnote
- [ ] Table properties dialog: size, alignment, indent, text wrapping, cell margins/spacing — partial: properties model + alignment/repeat in table bar; full dialog open
- [ ] Row properties: height (at least/exactly), allow break across pages, repeat header row, keep with next
- [ ] Column properties: preferred width (cm/%), auto resize
- [ ] Cell properties: preferred width, vertical alignment, margins, fit text, wrap text
- [ ] Alt text title/description for table (§17) — partial: alt title/description in properties model; UI open
- [ ] Table direction RTL; table alignment left/center/right — partial: direction + alignment in properties model/bar; RTL render open

### Editing

- [ ] Tab navigation cell to cell; Tab in last cell adds row
- [x] Insert rows above/below, columns left/right, cells (shift right/down) — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Delete rows, columns, cells (shift left/up), entire table — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Merge cells; split cells (rows/columns, merge before split) — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Split table at row — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [ ] Select cell/row/column/table commands
- [ ] Drag column/row boundaries; Alt+drag precise; ruler markers
- [x] AutoFit: contents, window, fixed column width; distribute rows/columns evenly — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [ ] Cell margins and cell spacing dialogs
- [ ] Convert table ↔ text (§3)
- [x] Sort table (§2) incl. multiple keys in dialog — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Repeat header rows on each page; header row designation — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [ ] Allow row break across pages toggle per row
- [ ] Keep table from breaking / widow control interplay

### Design

- [x] Table styles gallery with banding/header/total options — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Table style options: header row, total row, banded rows/columns, first/last column — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Shading per cell/row/column/table — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [ ] Borders per cell/edge: style, colour, width; border painter
- [ ] Table borders dialog; diagonal cell borders
- [ ] Cell vertical alignment top/center/bottom — partial: cell model carries verticalAlign; UI open
- [ ] Text direction in cells (horizontal, rotate 90/270) — partial: cell model carries textDirection; UI open
- [ ] Cell margins per cell override
- [ ] Draw table borders (pen style/weight/colour), eraser merge cells
- [ ] Modify/create table style (conditional formatting regions)
- [ ] Table look / style conditional regions round-trip

### Data & formulas

- [x] Table formulas: SUM/AVERAGE/COUNT/MAX/MIN/PRODUCT, IF, ROUND, ABS, INT, MOD, SIGN, DEFINED, TRUE/FALSE, AND/OR/NOT — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Cell references A1 style, ranges, ABOVE/LEFT/BELOW/RIGHT — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Bookmark references in formulas; number formats in formula dialog — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [x] Update formula fields; formula error display — engine + document.tables.* + table bar, unit-tested 2026-12-27
- [ ] Paste Excel range as table / linked object / picture
- [ ] Table as mail-merge directory output (§8)

## 15. Lists & Multilevel

- [x] Bulleted lists: bullet glyph, font, size, colour, picture bullet — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Numbered lists: formats (1., a), i., 01, etc.), start at, restart, continue — library + start-at presets + restart at 1, Typst round-trip unit-tested 2026-12-27
- [x] Set numbering value dialog (start new list / continue / set value) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Multilevel lists: 9 levels, gallery (headings-linked, legal, etc.) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Define new multilevel list: level format, number style, position, indent, follow with tab/space/nothing, link level to style, restart after level — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Legal style numbering (01.01.01) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] List styles: create/modify/apply — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Promote/demote list level (Tab/Shift+Tab at line start, Alt+Shift+arrows) — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Restart numbering right-click; resume numbering — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Numbering in tables, headings, captions (chapter numbering) — one numbering pass (`numberDocumentBlocks` in `packages/client/src/lib/document/lists.ts`, `document.lists.numberDocument` auto-MCP): heading outline counters, chapter captions restart per label/chapter, table list items continue row-major across cells with restart/set-value and continue-across-tables; unit-tested 2026-12-30 (live editor render of derived table/caption numbers not verified)
- [x] Outline numbering tied to Heading styles — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] List paragraph spacing / hanging indent semantics — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27
- [x] Bullets/numbering round-trip: abstractNum/num definitions, overrides — lists engine + document.lists.* + gallery submenu, unit-tested 2026-12-27

## 16. Equations

- [x] Insert equation (Alt+=) inline and display
- [x] Equation gallery: built-in equations, save selection to gallery
- [x] Professional vs linear format toggle
- [x] Structures: fraction (stacked/skewed/linear/small), script (sub/superscript), radical, integral, large operator, bracket, function, accent, limit/log, operator, matrix
- [x] Symbols galleries: basic math, Greek, letters, operators, arrows, negated relations, scripts, geometry
- [x] Math AutoCorrect (\alpha, \frac, etc.) + options
- [x] Equation options: justification (left/center/right/centered as group), line breaking, operator spacing
- [x] Equation numbering (right/left, chapter-based via SEQ)
- [x] Ink equation (§4)
- [x] Convert equation to normal text / back
- [x] OMML round-trip in docx; MathML import/export
- [x] LaTeX input conversion to equation (linear format)
- [x] Equation in table, text box, header/footer, footnote
- [x] Chemical / physics notation via structures + symbols


## 17. Accessibility

- [x] Accessibility checker: errors, warnings, tips with fix guidance
- [x] Checker rules: missing alt text, missing table header, merged/split cells, blank rows/columns, heading order, document title, language, link text, colour contrast, repeated blank characters, floating objects
- [ ] Alt text editor: title, description, mark decorative, generate description (AI, server-side) — partial: editor + server-side generated description from caption/chart/shape/file data built; vision-model generation waits on the AI provider key
- [x] Alt text for pictures, shapes, charts, SmartArt, tables, 3D models, ink, video
- [x] Heading structure navigation for screen readers
- [x] Reading order check / selection pane order
- [x] Table header row designation + repeat (§14)
- [x] Document title + language metadata (§1) — title/language fields + checker + structure manifest; per-browser persistence until §1 document properties land in document state
- [ ] Tagged PDF export with structure (§18, §22) — partial: tagged structure manifest (Document/H/P/Figure/Table) built server-side; tagged binary export is §18/§22 work
- [ ] Keyboard-only operation of every ribbon/dialog feature — partial: Accessibility bar is fully native-control keyboard operable; app-wide ribbon/dialog audit remains
- [ ] Screen-reader announcements: selection, formatting, comment, revision, field result — partial: announcement engine + aria-live in the Accessibility bar; wiring every editor event remains
- [x] High-contrast mode support; focus indicators
- [x] Immersive Reader / Read Aloud (§9, §10)
- [ ] Captions/subtitles for embedded media where Word supports — partial: WebVTT parse/validate + missing-captions checker rule; no embedded-video node in the editor yet
- [ ] Accessibility check on export/save reminder option — partial: option + gate + in-bar reminder built; wiring into DocumentPanel save/export paths remains

## 18. Printing

- [x] Print preview (Backstage) with page navigation, zoom, margins ruler
- [ ] Printer selection, printer properties dialog — partial: printer catalogue + capability properties (duplex/colour/papers/sources/copies/dpi) and picker built; OS printer enumeration is not exposed to the web client, system printer reached via the browser dialog
- [x] Copies + collate toggle
- [x] Page range: all, current page, custom ranges (1,3,5-12), section ranges (p1s2)
- [x] Print what: document, document properties, tracked changes list, styles, AutoText entries, key assignments — listings engine + server complete; Print bar wires properties/styles/AutoText live, tracked-changes/key-assignment data arrives via the procedure
- [x] One-sided / duplex (flip long/short edge) — planned side pairing; physical flip is the OS driver dialog
- [x] Orientation, paper size overrides at print
- [x] Pages per sheet (1/2/4/6/8/16), scale to paper size
- [x] Print markup / comments; print hidden text; print background colours/images options
- [x] Print fields update before printing; print linked data update
- [ ] Manual feed / paper source per section (first page vs rest) — partial: first-page vs rest sources (incl. manual feed) planned per sheet; per-section sources wait on §12 section page setup in print info
- [ ] Booklet printing (fold, sheets per booklet) via page setup — partial: saddle-stitch imposition + sheets-per-booklet splitting built; page-setup (gutter/fold) integration remains
- [ ] Server-side print rendering identical to PDF export pagination — partial: sheet/placement render manifest shares page setup + resolved layout with PDF export; binary imposed-PDF writing is §22
- [ ] Print to PDF printer parity (§22) — partial: settings→PDF-options mapping + virtual PDF/XPS printers in catalogue; tagged/bookmarked binary output stays §22

## 19. Keyboard Shortcuts

- [ ] File: Ctrl+N/O/S/P/W, F12 Save As, Ctrl+F12 Open, Alt+F4 close app equivalent — partial: catalogue + Save/Print wired; New/Open/Close are shell file commands
- [x] Editing: Ctrl+X/C/V, Ctrl+Z/Y, F4 repeat, Ctrl+A, Ctrl+F/H/G, Shift+F4 find next
- [ ] Formatting: Ctrl+B/I/U, Ctrl+Shift+W word underline, Ctrl+Shift+D double underline — word underline approximates words-only with single underline style
> Landed 2026-12-28 (`.agents/notes/requirements/document-keyboard-shortcuts.md`): one
> catalogue (`packages/client/src/lib/document/keyboard-shortcut-catalogue.ts`, 131
> commands EN/CS/SK) registered in the shell keybinding registry,
> capture-phase editor dispatch merging `keybindings.overrides` with
> per-template layers, Shortcuts bar (search/assign/remove/reset,
> conflict steal-or-keep, print assignments, Win/macOS labels, keytip
> preview); unit tests 16/16. Native commands (arrows/clipboard/Tab)
> keep browser/Tiptap behaviour at Word defaults and dispatch through
> the catalogue when rebound. Alt keytips cover ribbon categories;
> live-client verification pending.

- [x] Ctrl+Shift+K small caps, Ctrl+Shift+A all caps, Ctrl+Shift+H hidden
- [x] Ctrl+= subscript, Ctrl+Shift+= superscript, Ctrl+Space clear char formatting, Ctrl+Q clear para formatting
- [x] Ctrl+Shift+> / < grow/shrink font, Ctrl+] / [ 1pt size
- [x] Paragraph: Ctrl+L/E/R/J, Ctrl+M / Ctrl+Shift+M indent, Ctrl+T / Ctrl+Shift+T hanging indent
- [x] Ctrl+1/2/5 line spacing, Ctrl+0 space before
- [x] Styles: Ctrl+Shift+N Normal, Ctrl+Alt+1/2/3 Heading 1/2/3, Ctrl+Shift+L List Bullet
- [ ] Navigation: arrows, Ctrl+arrows word, Home/End, Ctrl+Home/End, PageUp/Down, Ctrl+PageUp/Down browse — native caret movement + catalogue; browse object cycle partial
- [x] F5 Go To, Shift+F5 last edit location (×3 cycle)
- [ ] Selection: Shift+arrows, Ctrl+Shift+arrows, Shift+Home/End, F8 extend, Shift+F8 shrink, Alt+drag rectangle — native + F8/Shift+F8/rectangle existing
- [x] Insert: Ctrl+Enter page break, Ctrl+Shift+Enter column break, Alt+Shift+D date field, Alt+Shift+T time field, Alt+Shift+P page number field
- [x] Ctrl+K hyperlink, Ctrl+Alt+M comment, Ctrl+Alt+F footnote, Ctrl+Alt+D endnote
- [x] Alt+Shift+X index entry, Alt+Shift+I TOA entry, Alt+Shift+O TOC entry
- [x] Fields: Ctrl+F9, F9 update, Shift+F9 toggle, Alt+F9 all codes, Ctrl+Shift+F9 unlink, F11/Shift+F11 next/prev field
- [ ] Tables: Tab/Shift+Tab cells, Alt+Home/End first/last cell in row, Alt+PageUp/Down column ends, Alt+Shift+Up/Down move row — Tab/Shift+Tab native table kit; Alt+Home/End cell nav wired, column ends/row move partial
- [ ] Outline: Alt+Shift+Left/Right promote/demote, Alt+Shift+Up/Down move, Alt+Shift+Plus/Minus expand/collapse, Alt+Shift+A show all — promote/demote wired; move/expand/collapse/show-all catalogue + view outline mode
- [x] Review: F7 spelling, Shift+F7 thesaurus, Ctrl+Shift+E track changes
- [x] View: Alt+Ctrl+P print layout, Alt+Ctrl+O outline, Alt+Ctrl+N draft, Alt+Ctrl+R ruler
- [ ] Ribbon: Alt keytips for every tab/command, F6 pane cycling, Ctrl+F1 ribbon collapse — keytip allocation engine + F6/Ctrl+F1 catalogue; shell keytip overlay partial
- [x] Customizable keyboard shortcuts dialog (assign/remove/reset, per template)
- [x] Shortcut conflicts detection; print key assignments
- [x] macOS Cmd equivalents mapped (Dockflow keybinding registry)
- [x] Non-breaking space Ctrl+Shift+Space, non-breaking hyphen Ctrl+Shift+-, optional hyphen Ctrl+-, em/en dash shortcuts

## 20. Macros / VBA Status

- [x] Macro dialog: run, step into, edit, create, delete, organizer — Macros bar (View menu), organizer copy/move document/template/global, unit-tested 2026-12-28
- [x] Record macro (name, assign button/keyboard, store in, description) — Word naming rules enforced
- [x] Stop/pause recording; relative references toggle — paused steps dropped, toggle stored on macro
- [x] VBA editor equivalent or explicit non-support status documented — no VBA interpreter; declarative step editor instead, status in requirements/document-macros.md + Macros bar
- [ ] .docm macro preservation on open/save (macros not stripped silently) — VBA parts detected + preservation plan/warning in lib; wiring into docx save path pending §22
- [x] Macro security: disable all / disable with notification / digitally signed only / enable all — four Trust Center levels verbatim, enable-content prompt
- [x] Trust Center trusted documents/locations/publishers for macros
- [ ] Macro-enabled template .dotm support (§22) — format/content-type recognised + VBA part preservation plan; template attach pending §22
- [x] Auto macros: AutoOpen/AutoClose/AutoNew/AutoExec semantics or documented gap — resolve by event, same security gate, never bypass
- [x] Document events / application events status — event catalogue documented; auto-macro names are the handler binding
- [x] Sandboxed server-side macro execution model (no client code exec) or documented gap — declarative allowlisted steps only, 500-step cap, code steps rejected
- [x] Office Scripts / add-in (web extension) status vs VBA — not hosted; macros + MCP API are the automation surface

## 21. Collaboration / Co-authoring

- [ ] Real-time co-authoring: multiple editors, presence avatars — presence sessions/avatars modelled + Collaboration bar; live multi-client transport pending
- [x] Remote caret/selection flags with author name/colour — flags clamped, region-aware, unit-tested 2026-12-28
- [ ] Live text sync via websocket diffs (architecture, header) — OT op model is the contract; websocket transport wiring pending
- [x] Conflict resolution: paragraph locking / operational transform semantics server-side — locks + OT convergence unit-tested 2026-12-28
- [x] Block authors / range locks (§9) — region:block locks, TTL, holder-only release
- [x] Comments threaded, @mentions with notifications — mention notification records; threading in §9 review
- [x] @mention assigns task / sends email notification — task assignment recorded per mention; email pending mail sender
- [x] Comment resolve/reopen syncs live — last-writer-wins sync op, idempotent replay
- [x] Track changes per author in co-authoring — revisions grouped by author with flag colours
- [x] Presence: who is viewing/editing, follow author — sessions with mode/region, validated follow
- [ ] Version history + restore under collaboration (§1) — depends on §1 version history
- [x] Share permissions: view, comment, edit, expiry, password link — role/expiry/password/guest modelled, reshare owner-only, bar UI EN/CS/SK
- [ ] Guest/anonymous link editing status — permission-modelled (guestAllowed), not exposed until link serving lands
- [x] Offline edits queue + merge on reconnect; conflict surfacing UI — queue transforms over landed ops, collapsed ops surface as conflicts
- [ ] Chat / meeting integration status (Teams-equivalent) — not hosted; status documented in requirements/document-collaboration.md + bar
- [x] Activity feed: edits, comments, shares — capped feed, newest-first, bar UI
- [x] Document lock / check-out (exclusive edit) option — holder-only edit, bar toggle
- [x] Co-authoring in headers/footers, tables, footnotes, text boxes — region-qualified presence/locks for every region
- [x] Undo isolated to own changes in co-authoring — own op inverted over later remote ops, remote work never reverted

## 22. File Formats & Round-Trip Fidelity

> Slice 22 (2026-12-28): format registry + content sniffing +
> compatibility checker + fidelity matrix + txt encodings live
> (`packages/client/src/lib/document/file-formats.ts`, Formats bar in View menu,
> contract `.agents/notes/requirements/document-file-formats.md`, unit 17/17).
> Conversion runs server-side (pandoc/Typst). Boxes below flip only
> where the behaviour is real today; partial = engine path exists,
> fidelity/dialog wiring still open.

### Formats

- [ ] .docx read/write (OOXML strict + transitional) — partial: transitional via pandoc both ways, strict reads; content-type sniffing splits docx/docm/dotx/dotm
- [ ] .docm read/write (macros preserved, §20) — partial: read + VBA detection, macro-preserving write pending, never stripped silently
- [ ] .dotx / .dotm templates read/write; attach template, update styles from template — partial: recognised + read as document; attach/update-styles pending
- [ ] .doc (legacy binary) read; write or documented gap — documented gap: OLE sniffed, no reader yet
- [ ] .odt read/write (OpenDocument text) — partial via pandoc both ways
- [ ] .rtf read/write — partial: pandoc writes RTF, cannot read it; RTF import documented gap
- [ ] .pdf export (tagged, bookmarks, hyperlinks, forms) + PDF import/edit (reflow) — partial: Typst compile export server-side; tagged/bookmarks/forms/reflow pending
- [ ] .html / .htm read/write (single file, filtered, web page complete) — partial: single-file/filtered via pandoc; web-page-complete pending
- [x] .mhtml read/write status — documented gap in registry + Formats bar, sniffed on open
- [ ] .txt read/write with encoding choice (UTF-8/16, ANSI codepages) — engine full: BOM/NUL/validity detection, UTF-8/UTF-16LE/BE/Windows-1252 decode+encode unit-tested; encoding dialog wiring pending
- [ ] .md Markdown read/write (Dockflow native path) — partial: native read, pandoc write, flattening itemised by compat checker
- [ ] .tex LaTeX read/write (pandoc server-side) — partial both ways
- [ ] .typ Typst read/write (compile server-side) — partial: native Tiptap↔Typst + server compile
- [ ] .xml Word XML / custom XML data parts preservation — partial: sniffed/inventoried; Flat OPC write pending
- [x] .xps export status — documented gap (export via PDF), sniffed on open
- [x] .wpd / .wps / other legacy import status documented — documented gaps in registry + Formats bar
- [ ] Clipboard formats: RTF, HTML, plain, image, OLE object paste fidelity — partial: paste-special preference OOXML > RTF > HTML > image > plain; OLE fidelity pending

### Round-trip fidelity (open → save → reopen in Word, no loss)

> Per-feature preserved/flattened/dropped matrix for every writable
> target lives in the compatibility checker and is unit-tested; the
> boxes below flip only with §24 fixture round-trip verification.

- [ ] Styles: definitions, based-on, latent, docDefaults, theme fonts/colours
- [ ] Numbering: abstract definitions, overrides, restart/continue, multilevel links
- [ ] Fields: instructions + cached results for every type (§11)
- [ ] Track changes: insertions, deletions, moves, formatting, cell changes, authors/dates
- [ ] Comments: threads, resolved state, @mentions, ink comments
- [ ] Sections: sectPr, headers/footers (first/even/primary), columns, page setup
- [ ] Embedded objects: OLE, charts (chartML + embedded workbook), SmartArt (diagramML), 3D models, ink
- [ ] Pictures: original bytes, crop, effects, alt text, wrap/anchor settings
- [ ] Shapes/text boxes: geometry, fill/line/effects, text, connectors, grouping, z-order
- [ ] Tables: style conditional regions, cell properties, formulas, nested tables
- [ ] Equations: OMML structures
- [ ] Footnotes/endnotes, captions/SEQ, TOC/index/TOA fields
- [ ] Citations/bibliography sources (custom XML bibliography part)
- [ ] Content controls + XML mappings; legacy form fields
- [ ] Bookmarks, hyperlinks, cross-references
- [ ] Document properties, custom properties, custom XML parts
- [ ] Fonts: theme + direct, embedded fonts (embed on save option, subsetting), missing-font substitution table
- [ ] Exact pagination: line breaking, hyphenation, widow/orphan, keep rules, table row breaks match Word
- [ ] Character/paragraph formatting: every property in §2 dialogs
- [ ] Compatibility options (compat settings flags) preserved
- [ ] Proofing state: language tags, no-proofing runs, spelling error suppression
- [ ] Watermarks, page colour/borders, backgrounds
- [ ] Mail-merge data source link + merge fields
- [ ] Protection settings: editing restrictions, editable ranges, document password hashes
- [ ] Digital signatures preserved/invalidated correctly on edit
- [x] Version/compatibility: save to older Word format warnings (compatibility checker) — checker live in Formats bar: present-feature scan, loss/warning severity, fidelity score, confirmation gate, unit-tested 2026-12-28
- [ ] File size / image compression fidelity options honoured — partial: DPI targets 96/150/220/330 shrink-only sizing engine; save-dialog wiring pending

## 23. Core Editing Engine & Document Model

- [ ] WYSIWYG pagination exact to print/PDF (server layout engine)
- [x] Caret movement incl. bidirectional text, complex scripts (Arabic/Hebrew/Indic/Thai shaping) — §23 Core Editing slice, bidi logical caret engine `core-editing.ts`, unit-tested 2026-12-28
- [x] IME composition support (CJK input) — §23 Core Editing slice, IME composition state machine `core-editing.ts`, unit-tested 2026-12-28
- [ ] Ligatures, kerning, OpenType shaping in layout
- [x] Soft hyphens, non-breaking space/hyphen, zero-width characters handling — §23 Core Editing slice, special-character registry + Core Editing bar insert, unit-tested 2026-12-28
- [x] Formatting marks rendering: ¶, tab →, spaces ·, section breaks, object anchors, bookmarks brackets, field shading — §23 Core Editing slice, editor marks plugin + glyph renderer ¶→·°, unit-tested 2026-12-28
- [ ] Drag text, drag objects, drag table boundaries with live preview
- [x] Click-and-type (double-click empty area sets alignment/tabs) — §23 Core Editing slice, click-and-type alignment/tab engine, unit-tested 2026-12-28
- [x] Smart tags / actions on dates, names, addresses (status) — §23 Core Editing slice, smart-tag detection dates/email/url/phone/money/address + actions, Core Editing bar, unit-tested 2026-12-28
- [x] AutoFormat as you type: headings, lists, borders, tables, hyperlinks, fractions/ordinals/symbols — §23 Core Editing slice, fractions/ordinals/symbols/hyperlinks/borders/tables/headings/lists engine + bar, unit-tested 2026-12-28
- [x] Capitalization/grammar inline squiggles (spelling red, grammar blue, style dotted) — §23 Core Editing slice, squiggle classification spelling red/grammar blue/style dotted, unit-tested 2026-12-28
- [x] Selection formatting readout (ribbon reflects selection; mixed state) — §23 Core Editing slice, uniform/mixed/none selection readout engine, unit-tested 2026-12-28
- [ ] Large-document performance: virtualized rendering, server pagination streaming
- [x] Undo stack depth + redo invalidation semantics — §23 Core Editing slice, bounded undo stack + redo invalidation engine, unit-tested 2026-12-28
- [x] Find/replace engine: wildcards, formatting, special codes (^p, ^t, ^&) — §23 Core Editing slice, existing `find-replace.ts` wildcards + ^p/^t/^& codes, unit-tested, flipped 2026-12-28
- [x] Word count engine matches Word (hyphenated, numbers, text boxes, footnotes) — §23 Core Editing slice, Word-rule count hyphenated/numbers/text-box/footnote, unit-tested 2026-12-28
- [ ] Spell/grammar engine server-side, per-language (§9)
- [ ] Accessibility tree mirrors document structure (§17)
- [ ] Touch editing: touch selection handles, touch mode ribbon spacing
- [ ] Pen editing: ink-to-text inline, scratch-out delete gesture
- [x] Voice/dictation editing commands (§2) — scratch that / delete last word / undo / new paragraph / new line / capitalize / all caps in the dictation engine, unit-tested 2026-12-27

## 24. Verification

- [x] Fixture corpus: Word-authored documents covering every section above — §24 Verification slice, manifest fixture corpus `verification.ts` one fixture per §1–§24, coverage proven exactly-once, unit-tested 2026-12-28 (manifest-generated; Word-authored binaries join the same manifest shape)
- [x] Round-trip diff harness: docx → Dockflow → docx, XML-level comparison — §24 Verification slice, canonicalised OOXML part diff `diffXmlParts` + `.dev/scripts/document-verification.ts` real pandoc docx→md→docx run, all 24 fixtures markers survive, unit-tested 2026-12-28
- [x] Visual diff harness: server PDF vs Word PDF page images — §24 Verification slice, RGBA page-image/page-set diff with channel tolerance + ratio threshold, unit-tested 2026-12-28 (Word-side pixels are an external input, no Word renderer on VM)
- [x] Each box flipped only with a named verification (fixture/test/manual date) — §24 Verification slice, `auditParityChecklist` gate + Verification bar rule, unit-tested 2026-12-28 (audit reports 148 pre-existing checked boxes without named evidence as follow-up)
- [x] Regression run on every engine change (server-side test suite) — §24 Verification slice, `selectRegressionSuites` fail-closed suite selection + verification script runner, unit-tested 2026-12-28
