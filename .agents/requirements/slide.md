# Slide — PowerPoint Parity Checklist <!-- req:slide-0001 -->

## Implemented requirements <!-- req:slide-0002 -->

## Slide <!-- req:slide-0003 -->

Status: partial (PRD §5.13). The canvas presentation editor is live; <!-- req:slide-0004 -->
counted boxes at the last contract extraction: 268 checked / 328
open in the checklist below, which is the parity record, and
parity work resumes after the freeze (PRD §10). Checklist
annotations record slices through 22, beyond the master plan's
slice scopes. The exact contract extracted from the master plan
and the Record/Review slice plans, merged and deduplicated with
status checked against code, is in the Contract sections below
and the module contracts linked there; future remainder, open
decisions and honest partials are not in this header and live in
the open checklist boxes.

### Purpose <!-- req:slide-0005 -->

The `slide` panel builds and presents decks — slides, shapes, tables, <!-- req:slide-0006 -->
charts, ink, transitions, animations — with PPTX import/export on the
server, so a deck round-trips between Dockflow and PowerPoint files.

### Behaviour and interfaces <!-- req:slide-0007 -->

- Slide list and sorter, drag/resize shapes, text/shape/image/table/ <!-- req:slide-0008 -->
  chart/ink insertion, layouts, themes, slide sizes, transitions,
  entrance animations, hidden slides/shapes, find and replace,
  undo/redo, a format inspector, notes, templates, and present mode
  with click-stepped animations, auto-advance, hidden-slide skipping,
  and black/white screen.
- File depth: document properties, recent presentations with pinning, <!-- req:slide-0009 -->
  rename, Save a Copy / Save As (.pptx or server-rendered PDF), mark
  as final (read-only until unmarked), a Document Inspector report,
  and AutoRecover snapshots while dirty.
- Coordinates are inches, origin top-left — the PPTX unit. Tools <!-- req:slide-0010 -->
  register through the global toolbar, focused-target actions,
  omnibar, context menus, and rebindable keybindings (F5/Shift+F5
  present); EN/CS/SK throughout.

### API, data and persistence <!-- req:slide-0011 -->

- Deck model `plugins/slide/functions/slide-model.ts`, shared client/server and <!-- req:slide-0012 -->
  zod-validated: `SlideDeck` (title, size, theme, footer options,
  properties, final flag, slides), `Slide` (background, notes, layout,
  hidden, transition, shapes), `SlideShape` (kind, geometry in inches,
  text and format fields, table/chart/image/ink payloads). Fields
  added after slice 1 carry zod defaults, so older decks parse
  unchanged.
- tRPC `presentations.*` (`packages/server/src/presentations.ts`): <!-- req:slide-0013 -->
  list/get/create/update/delete, duplicate, templates, statistics,
  `exportPptx` (PptxGenJS plus transition/animation/hidden/alt-text
  XML injection), `importPptx` (PresentationML parse: shapes, tables,
  charts, notes, transitions, animations), and PDF export. Every
  procedure is an MCP tool automatically (`dockflow_presentations_*`).
- Decks persist in Postgres `presentations` (per account, deck JSON, <!-- req:slide-0014 -->
  optimistic concurrency via `baseUpdatedAt`) with a localStorage
  mirror; AutoRecover snapshots live in localStorage while dirty.

### Configuration <!-- req:slide-0015 -->

Deck-level configuration (theme, layout set, slide size, footer/date/ <!-- req:slide-0016 -->
slide-number, properties) lives in the deck model; panel behaviour
follows the shell settings, theme registry, and profile layers. There
is no dedicated `slide` namespace in `settings.yaml` today; adding
one follows the schema-driven settings contract when panel-level
preferences land.

### Invariants and security <!-- req:slide-0017 -->

- Import, export, and PDF rendering run on the server (ADR-0017); the <!-- req:slide-0018 -->
  client edits the validated deck model and sends whole-deck saves
  with optimistic concurrency, so a stale save never overwrites a
  newer deck silently.
- A deck marked final rejects content updates server-side except <!-- req:slide-0019 -->
  unmarking. Every procedure requires a session and is scoped to the
  owning account.
- PPTX round-trip preserves the modelled subset (geometry, format, <!-- req:slide-0020 -->
  tables, charts, notes, transitions, animations, ink as freeform);
  unmodelled PresentationML stays out rather than being faked.

### Verification <!-- req:slide-0021 -->

`.dev/scripts/slide-smoke.ts` verifies deck operations and PPTX <!-- req:slide-0022 -->
round-trips (notes, hyperlink, chart, table, transition, animation,
ink); `bun run verify` gates unit tests, format, and UI screenshots.
Parity boxes flip only on end-to-end verification (ADR-0022).

### Contract — deck model <!-- req:slide-0684 -->

- Deck model `plugins/slide/functions/slide-model.ts`, shared <!-- req:slide-0685 -->
  client/server and zod-validated: `SlideDeck` (title, width/height
  in inches, theme, footer text, show slide number/footer/date,
  document properties, final flag, slides, and the defaulted
  settings objects the slices added — show, record and review
  settings among them), `Slide` (id, background, notes, layout,
  hidden, transition, shapes, recording), `SlideShape` (id, kind,
  geometry in inches, rotation, flip, name, role, text and format
  fields, hyperlink, alt text, locked, hidden, animation, and
  table/chart/image/ink payloads). Shape kinds are text, rect,
  ellipse, line, image, triangle, diamond, arrow, star, table,
  chart and ink. Coordinates are inches, origin top-left — the
  PPTX unit. Every field added after slice 1 carries a zod
  default/prefault, so decks saved by older builds parse unchanged.
- Layouts, themes and sizes live in <!-- req:slide-0686 -->
  `plugins/slide/functions/slide-layouts.ts`: 8 layouts (title,
  title-content, two-content, section, title-only, blank,
  comparison, picture-caption), 6 built-in themes and 6 slide-size
  presets. `createSlideFromLayout` themes and scales placeholders;
  `applyLayoutToSlide` carries title/body text into new
  placeholders and keeps free shapes; `applyThemeToDeck` restyles
  backgrounds, placeholders and section bands deck-wide. Pure deck
  operations (duplicate, arrange, align, find/replace, table/chart
  factories, visible-slide list) live in
  `plugins/slide/functions/slide-operations.ts`.
- Ink shapes (kind `ink`) carry points in inches with <!-- req:slide-0687 -->
  pressure/tilt/time, tool (pen/highlighter/pencil), width, colour,
  opacity and dash; the pure engine
  `plugins/slide/functions/slide-ink.ts` does RDP simplify, bounds,
  hit-test, stroke/point erase with splitting, lasso select,
  move/resize, Ink to Shape recognition (line/rect/ellipse/
  triangle), convert to freeform shape, replay timeline, pen
  presets and ruler angle snap. Ink round-trips through PPTX as
  custGeom freeform.
- Record (§9) and Review (§10) are module contracts: <!-- req:slide-0688 -->
  [slide-record.md](slide-record.md) and
  [slide-review.md](slide-review.md). Transitions (§6) and Slide
  Show (§8) are [slide-transitions.md](slide-transitions.md) and
  [slide-show.md](slide-show.md).

### Contract — server, client and persistence <!-- req:slide-0689 -->

- Server `presentations.*` tRPC (`packages/server/src/presentations.ts` <!-- req:slide-0690 -->
  plus its part modules), therefore MCP tools
  `dockflow_presentations_*` automatically: list/get/create/
  update/delete, duplicate, templates and create-from-template,
  statistics, recent presentations with pinning, rename, Save a
  Copy / Save As (.pptx or server-rendered PDF, one page per
  visible slide), mark as final, Document Inspector report, and
  the per-area catalogue/operation procedures (show, record,
  review among them). Every procedure requires a session and is
  scoped to the owning account.
- `exportPptx` uses PptxGenJS plus transition, animation, hidden <!-- req:slide-0691 -->
  and alt-text XML injection (`packages/server/src/slide-pptx.ts`)
  and returns base64; document properties round-trip through PPTX
  core properties. `importPptx` parses PresentationML with JSZip:
  slides in presentation order, shapes with geometry, fill, line,
  font, underline, strike, hyperlink and alt text, pictures,
  tables, charts, speaker notes, hidden slides, transitions and
  entrance animations. PPTX round-trip preserves the modelled
  subset; unmodelled PresentationML stays out rather than being
  faked.
- Decks persist in Postgres `presentations` (per account, deck <!-- req:slide-0692 -->
  JSON, optimistic concurrency via `baseUpdatedAt`, so a stale save
  never overwrites a newer deck silently) with a localStorage
  mirror. A deck marked final rejects content updates server-side
  except unmarking, and the panel shows a read-only banner.
  AutoRecover snapshots the deck to localStorage every 30s while
  dirty and offers recovery on open when the snapshot is newer
  than the saved row (pure decision logic in
  `plugins/slide/functions/slide-file.ts`).
- Client `plugins/slide/components/SlidePanel.tsx` (panel id <!-- req:slide-0693 -->
  `slide`, orchestration only) with split sections in
  `plugins/slide/components/slide/` (canvas including Draw
  Table overlay, thumbnail, shape view for every kind, inspector
  hosting the File/Insert/Font/Paragraph/Drawing/Editing/Record/
  Review sections, clipboard pane, banners, and the contributions,
  keybindings and clipboard hooks): slide-list sidebar with drag
  reorder, transition star and hidden dimming; canvas editor with
  drag move, corner resize, double-click text edit, zoom, gridlines
  and snap; slide sorter; inspector for layout, background,
  transition, theme, size, footer/date/number, shape format,
  arrange/align, animation, table/chart data and find & replace;
  tools via global toolbar, focused-target actions, omnibar,
  context menus and rebindable keybindings (Cmd+S/M/D/Z/Y,
  Cmd+B/I/U, arrows nudge, Delete, F5/Shift+F5 present); EN/CS/SK
  throughout. Present mode skips hidden slides, plays per-slide
  transitions and click-stepped entrance animations, auto-advances
  on timings, and supports black/white screen and
  Home/End/PageUp/PageDown navigation; the full show contract is
  [slide-show.md](slide-show.md).
- Import, export and PDF rendering run on the server (ADR-0017); <!-- req:slide-0694 -->
  the client edits the validated deck model and sends whole-deck
  saves with optimistic concurrency. There is no dedicated `slide`
  namespace in `settings.yaml`; deck-level configuration (theme,
  layout set, slide size, footer/date/slide-number, properties)
  lives in the deck model and panel behaviour follows the shell
  settings, theme registry and profile layers.

### Contract — settled dependency decisions <!-- req:slide-0695 -->

The maintainer chose a custom Slide editor with PptxGenJS export <!-- req:slide-0696 -->
and a custom PresentationML parser import (2026-12-27); both are
in code (`pptxgenjs` dependency, `packages/server/src/slide-pptx.ts`)
and are not open decisions. PDF export renders server-side with
pdf-lib. No other dependency decision is recorded in the plan.

### Contract — verification <!-- req:slide-0697 -->

- `.dev/scripts/slide-smoke.ts` verifies deck operations and PPTX <!-- req:slide-0698 -->
  round-trips (notes, hyperlink, chart, table, transition,
  animation, ink, properties, final flag, inspector, templates,
  statistics); unit tests under `.dev/tests/unit/slide-*.test.ts`
  cover the pure engines (model, ink, file, show, transitions,
  record, review). Older decks parsing unchanged is smoke-tested.
- A parity box flips only in the change that lands and verifies <!-- req:slide-0699 -->
  it, with the verification named inline (ADR-0022).

### Links <!-- req:slide-0023 -->

- Product: [PRD §5.13](../PRD.md); requirements: <!-- req:slide-0024 -->
  [slide.md](slide.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md), <!-- req:slide-0025 -->
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plan: [slide-app](../plans/slide-app.md) (future remainder and <!-- req:slide-0700 -->
  sequencing; the implemented contract is the Contract sections
  above)
- Module contracts: [slide-show.md](slide-show.md), <!-- req:slide-0026 -->
  [slide-transitions.md](slide-transitions.md),
  [slide-review.md](slide-review.md),
  [slide-record.md](slide-record.md)
- Sibling contracts: [shell.md](shell.md), [sheet.md](sheet.md), <!-- req:slide-0027 -->
  [document.md](document.md)

## Parity checklist <!-- req:slide-0028 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:slide-0029 -->

> **Parity = every box checked + verified.** A feature is not done because it <!-- req:slide-0030 -->
> exists in some form; it is done when it behaves like Microsoft PowerPoint
> (current Microsoft 365 PowerPoint for Windows, unless noted), including
> edge cases, defaults, dialogs, keyboard behaviour, and file round-trip.
> Implementation works through this list **top-down**, section by section.
> **Update boxes as landed:** check `- [x]` only after the feature is
> implemented *and* verified against PowerPoint behaviour / a real `.pptx`
> round-trip; leave a short note (PR/commit/test file) next to checked items
> where useful. Do not check boxes for partial, stub, or demo-only work.

## Architecture (maintainer rule) <!-- req:slide-0031 -->

- **All processing is server-side; the client is frontend only.** <!-- req:slide-0032 -->
- Slide `.pptx` (and other format) parsing happens on the server. <!-- req:slide-0033 -->
- Export (`.pptx`, PDF, images, video, etc.) happens on the server. <!-- req:slide-0034 -->
- Slide thumbnail / preview rendering happens on the server. <!-- req:slide-0035 -->
- Other heavy work (chart rendering data, SmartArt layout, Morph <!-- req:slide-0036 -->
  interpolation, media transcoding, font embedding/subsetting, spellcheck
  dictionaries, search indexing) happens on the server.
- The client renders the editor canvas, captures input, sends edits to the <!-- req:slide-0037 -->
  server, and receives diffs back; it holds no authoritative document model
  and does no file-format processing.
- **Latency strategy:** optimistic local echo of the user's own edit on the <!-- req:slide-0038 -->
  canvas, debounced sync of edits to the server, and websocket diffs for
  server-confirmed state and remote/collaborator changes; reconcile local
  echo against server diffs without flicker or cursor/selection loss.
- Offline / disconnect behaviour, reconnect resync, and conflict resolution <!-- req:slide-0039 -->
  must not silently lose edits (see Collaboration).

<!-- req:slide-0040 -->

---

## 1. File / Backstage <!-- req:slide-0041 -->

- [x] New presentation (blank) (slice 1, slide-smoke) <!-- req:slide-0042 -->
- [x] New from template gallery (built-in templates, search, categories) (slice 3, slide-smoke) <!-- req:slide-0043 -->
- [ ] New from custom / organisation templates <!-- req:slide-0044 -->
- [ ] Open local file (`.pptx`, `.pptm`, `.ppt`, `.odp`, `.potx`, `.ppsx`, `.thmx`) <!-- req:slide-0045 -->
- [ ] Open from cloud / recent / shared-with-me <!-- req:slide-0046 -->
- [x] Recent presentations list (pin, remove, clear unpinned, slide count/size/final; slice 4, slide-file tests) <!-- req:slide-0047 -->
- [x] Save (in-place, dirty indicator, Ctrl+S) (slice 1, slide-smoke) <!-- req:slide-0048 -->
- [x] Save As (name + Dockflow/.pptx/PDF format picker; slice 4, slide-smoke) <!-- req:slide-0049 -->
- [x] Save a Copy (slice 3, presentations.duplicate) <!-- req:slide-0050 -->
- [ ] AutoSave toggle + status (cloud documents) <!-- req:slide-0051 -->
- [x] AutoRecover: 30s snapshot while dirty, restore/discard offer on open when newer than saved (slice 4, slide-file tests) <!-- req:slide-0052 -->
- [x] Rename document from title bar / backstage (title field + presentations.rename; slice 4) <!-- req:slide-0053 -->
- [x] Info: properties (title, author, subject, keywords, comments, category, status, company; PPTX core-props round-trip; slice 4, slide-smoke) <!-- req:slide-0054 -->
- [ ] Info: file size, slide count, created/modified dates, related people (slice 4: size/counts in File section, dates via presentations.info; related people open) <!-- req:slide-0055 -->
- [x] Protect Presentation: mark as final (server-enforced read-only, banner; slice 4) <!-- req:slide-0056 -->
- [ ] Protect Presentation: encrypt with password (open / modify) <!-- req:slide-0057 -->
- [ ] Protect Presentation: restrict access / IRM / sensitivity labels <!-- req:slide-0058 -->
- [ ] Protect Presentation: add digital signature <!-- req:slide-0059 -->
- [x] Inspect Document (notes, hidden slides/shapes, off-slide, hyperlinks, alt-text gaps, embedded images, properties + remove-all; custom XML/embedded docs n/a in model; slice 4) <!-- req:slide-0060 -->
- [ ] Check Accessibility (entry point from backstage) <!-- req:slide-0061 -->
- [ ] Check Compatibility (older PowerPoint versions) <!-- req:slide-0062 -->
- [ ] Manage Presentation: recover unsaved, version history, restore version <!-- req:slide-0063 -->
- [x] Export: create PDF (server pdf-lib, visible slides; XPS not offered; slice 4, slide-smoke) <!-- req:slide-0064 -->
- [ ] Export: create video (see Record / Export) <!-- req:slide-0065 -->
- [ ] Export: package for CD / package presentation (linked files, fonts, viewer) <!-- req:slide-0066 -->
- [ ] Export: create handouts in Word <!-- req:slide-0067 -->
- [ ] Export: change file type (all formats, see §23) <!-- req:slide-0068 -->
- [ ] Print backstage (see §19) <!-- req:slide-0069 -->
- [ ] Share: invite people, copy link, permission levels (view/edit), expiry <!-- req:slide-0070 -->
- [ ] Share: send as attachment / PDF / link via email <!-- req:slide-0071 -->
- [ ] Share: present online / share to Teams meeting <!-- req:slide-0072 -->
- [ ] Account: sign-in, connected services, licence / about <!-- req:slide-0073 -->
- [ ] Options dialog: General (start screen, mini toolbar, live preview, ScreenTip style) <!-- req:slide-0074 -->
- [ ] Options: Proofing (spelling, AutoCorrect, custom dictionaries) <!-- req:slide-0075 -->
- [ ] Options: Save (default format, AutoRecover interval, default location, embed fonts) <!-- req:slide-0076 -->
- [ ] Options: Language (editing / proofing / display languages) <!-- req:slide-0077 -->
- [ ] Options: Advanced (editing, cut/copy/paste, image size/quality, print, slide show, display) <!-- req:slide-0078 -->
- [ ] Options: Customize Ribbon (add/remove/reorder tabs, groups, commands; import/export customizations) <!-- req:slide-0079 -->
- [ ] Options: Quick Access Toolbar (customize, position, import/export) <!-- req:slide-0080 -->
- [ ] Options: Add-ins (manage COM/VSTO/web add-ins, enable/disable) <!-- req:slide-0081 -->
- [ ] Options: Trust Center (protected view, macro settings, trusted locations/documents, privacy) <!-- req:slide-0082 -->
- [ ] Close presentation / close app with unsaved-changes prompt <!-- req:slide-0083 -->
- [ ] Protected View for untrusted files (read-only banner, enable editing) <!-- req:slide-0084 -->
- [ ] File validation / repair corrupt presentation on open <!-- req:slide-0085 -->

## 2. Home <!-- req:slide-0086 -->

### 2.1 Clipboard <!-- req:slide-0087 -->

- [x] Cut / Copy / Paste (Ctrl+X/C/V) for text, shapes, slides, media (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0088 -->
- [x] Paste Special (keep source formatting, use destination theme, picture, unformatted text, embed/link) (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0089 -->
- [x] Paste options floating button + default paste behaviour setting (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0090 -->
- [x] Format Painter (single use, double-click lock, Esc cancel) (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0091 -->
- [x] Clipboard pane (history, paste all, clear all, item preview) (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0092 -->
- [x] Copy as picture (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0093 -->
- [ ] Drag-and-drop move/copy (Ctrl-drag) within and between presentations (slice 5: Ctrl-drag copies shape, thumbnail block drag; between presentations via clipboard) <!-- req:slide-0094 -->
- [ ] Cross-app paste fidelity (Word, Excel, browser, image files) (slice 5: text/HTML/image paste; rich fidelity remains) <!-- req:slide-0095 -->

### 2.2 Slides <!-- req:slide-0096 -->

- [x] New Slide (Ctrl+M) with current layout (slice 2, slide-smoke) <!-- req:slide-0097 -->
- [ ] New Slide dropdown: layout gallery with live previews (slice 2: 8-layout submenu + inspector picker) <!-- req:slide-0098 -->
- [ ] New Slide from reuse-slides pane (browse file, keep source formatting, insert all) <!-- req:slide-0099 -->
- [x] Layout picker for existing slide (reflow placeholders, preserve content) (slice 2, slide-smoke) <!-- req:slide-0100 -->
- [x] Reset slide to layout defaults (position, size, formatting) (slice 3, slide-smoke) <!-- req:slide-0101 -->
- [x] Duplicate slide (Ctrl+D in thumbnail pane) (slice 2, slide-smoke) <!-- req:slide-0102 -->
- [x] Delete slide(s) (slice 3, slide-smoke; UI deletes current, op multi) <!-- req:slide-0103 -->
- [x] Hide / unhide slide (slice 2, slide-smoke) <!-- req:slide-0104 -->
- [x] Slide thumbnail pane: multi-select (Ctrl/Shift), drag reorder, context menu (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0105 -->
- [x] Copy/cut/paste slides between presentations (theme handling prompt) (slice 5, slide-clipboard unit + slide-smoke) <!-- req:slide-0106 -->

### 2.3 Font <!-- req:slide-0107 -->

- [x] Font family picker (recent, theme fonts, all fonts, search, preview) (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0108 -->
- [x] Font size picker + custom size, increase/decrease font size (Ctrl+]/[) (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0109 -->
- [x] Bold, Italic, Underline (Ctrl+B/I/U) (slice 2, slide-smoke) <!-- req:slide-0110 -->
- [x] Strikethrough, subscript, superscript (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0111 -->
- [x] Text shadow, outline, glow, reflection, 3-D rotation (Text Effects) (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0112 -->
- [x] Character spacing (very tight/tight/normal/loose/very loose, custom pt) (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0113 -->
- [x] Kerning toggle, ligatures, number spacing/forms, stylistic sets (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0114 -->
- [x] Change case (sentence, lower, upper, capitalize each word, toggle) (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0115 -->
- [x] Clear all formatting (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0116 -->
- [x] Font colour (theme, standard, custom, recent, eyedropper) (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0117 -->
- [x] Highlight colour (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0118 -->
- [x] Font dialog (all character options, preview) (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0119 -->
- [x] Small caps / all caps, equalize character height, baseline offset (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0120 -->
- [x] Embedded / missing font substitution warning (slice 6, slide-font unit + slide-smoke) <!-- req:slide-0121 -->

### 2.4 Paragraph <!-- req:slide-0122 -->

- [x] Bullets: on/off, bullet gallery, custom bullet character/picture, colour, size, indent (slice 7, slide-paragraph unit + slide-smoke); picture bullet canvas-only, PPTX buBlip open <!-- req:slide-0123 -->
- [x] Numbering: on/off, numbering styles, start at, custom format (slice 7, slide-paragraph unit + slide-smoke); custom format canvas-only, PPTX carries style/start <!-- req:slide-0124 -->
- [x] Multilevel list promotion/demotion (Tab/Shift+Tab, Alt+Shift+arrows) (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0125 -->
- [x] Decrease/increase list level (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0126 -->
- [x] Line spacing (single, 1.5, double, exact, multiple; space before/after) (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0127 -->
- [x] Paragraph alignment: left, centre, right, justify, distributed (Ctrl+L/E/R/J) (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0128 -->
- [x] Text direction (horizontal, rotate 90°/270°, stacked) (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0129 -->
- [x] Align text in shape: top, middle, bottom; more options (slice 2, slide-smoke) <!-- req:slide-0130 -->
- [x] Convert to SmartArt (see §16) (layout picker by category + suggested layout, grouped/flat/top-only paragraph grouping, adjustable node cap with overflow merged into last node, in-place conversion keeping source text, convert back to text round-trips levels; server `presentations.convertToSmartArt`/`convertFromSmartArt`, slide-paragraph unit) <!-- req:slide-0131 -->
- [x] Columns in text box (number, spacing) (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0132 -->
- [x] Paragraph dialog (indents, spacing, tabs, line/page breaks) (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0133 -->
- [x] Ruler: indent markers, tab stops (left/centre/right/decimal), margins (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0134 -->
- [x] Tabs and backtab behaviour inside placeholders vs text boxes (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0135 -->
- [x] AutoFit: shrink text on overflow, resize shape to fit text, do not autofit (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0136 -->
- [x] Word wrap in shape, internal margins, anchor point (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0137 -->
- [x] Right-to-left paragraph direction, complex-script support (slice 7, slide-paragraph unit + slide-smoke) <!-- req:slide-0138 -->

### 2.5 Drawing (Home) <!-- req:slide-0139 -->

- [x] Shape gallery (recently used, lines, rectangles, basic, block arrows, equation, flowchart, stars/banners, callouts) (slice 8, slide-drawing unit + slide-smoke; 100+ presets, search, recently used) <!-- req:slide-0140 -->
- [x] Arrange: bring forward/to front, send backward/to back (slice 2, slide-smoke) <!-- req:slide-0141 -->
- [x] Arrange: selection pane entry (slice 8, slide-drawing unit + slide-smoke) <!-- req:slide-0142 -->
- [x] Arrange: align (left/centre/right/top/middle/bottom, relative to slide/selection) (slice 8, slide-drawing unit + slide-smoke; slide/selection) <!-- req:slide-0143 -->
- [x] Arrange: distribute horizontally/vertically (slice 8, slide-drawing unit + slide-smoke) <!-- req:slide-0144 -->
- [x] Arrange: rotate (90° L/R, flip horizontal/vertical, free rotate handle, exact angle) (slice 8, slide-drawing unit + slide-smoke; free-rotate handle + exact angle field) <!-- req:slide-0145 -->
- [x] Arrange: group / ungroup / regroup (slice 8, slide-drawing unit + slide-smoke) <!-- req:slide-0146 -->
- [x] Quick Styles gallery for shapes (slice 8, slide-drawing unit + slide-smoke; 12 theme-derived styles) <!-- req:slide-0147 -->
- [x] Shape Fill (theme, standard, custom, picture, gradient, texture, no fill) (slice 8, slide-drawing unit + slide-smoke; picture/texture canvas, PPTX solid fallback) <!-- req:slide-0148 -->
- [x] Shape Outline (colour, weight, dashes, arrows, no outline) (slice 8, slide-drawing unit + slide-smoke; cap/join/arrows PPTX round-trip) <!-- req:slide-0149 -->
- [x] Shape Effects (preset, shadow, reflection, glow, soft edges, bevel, 3-D rotation) (slice 8, slide-drawing unit + slide-smoke; PPTX effectLst/scene3d round-trip) <!-- req:slide-0150 -->
- [x] Shape Format pane entry (see §13) (slice 8, Drawing section in inspector) <!-- req:slide-0151 -->


### 2.6 Editing <!-- req:slide-0152 -->

- [x] Find (Ctrl+F) with results navigation and highlighting (slice 9: results list, prev/next, canvas marks, shapes/tables/notes) <!-- req:slide-0153 -->
- [x] Replace (Ctrl+H), replace all, match case / whole word (slice 9: replace one + all) <!-- req:slide-0154 -->
- [x] Select: Select All (Ctrl+A, context-aware), Select Objects, Selection Pane (slice 9; pane slice 8) <!-- req:slide-0155 -->
- [x] Undo (Ctrl+Z) multi-level, redo (Ctrl+Y), repeat (F4/Ctrl+Y), undo history dropdown (slice 9: labelled history, jump to step) <!-- req:slide-0156 -->
- [x] Spellcheck as-you-type underlines (see Review) (slice 9: browser dictionary in text editor, toggle; custom dictionary in §10) <!-- req:slide-0157 -->
- [x] AutoCorrect: capitalisation, replace text as you type, exceptions (slice 9: sentences/two capitals/days/smart quotes/dashes/symbols, user entries + exceptions) <!-- req:slide-0158 -->
- [x] AutoFit / AutoFormat as you type (bullets, ordinal, fractions, hyperlinks) (slice 9; AutoFit slice 7) <!-- req:slide-0159 -->
- [x] Smart cut-and-paste spacing adjustment (slice 9: paste into shape + drag move) <!-- req:slide-0160 -->
- [x] Drag text move/copy, double-click word, triple-click paragraph selection (slice 9) <!-- req:slide-0161 -->

## 3. Insert <!-- req:slide-0162 -->

### 3.1 Slides / Tables / Images <!-- req:slide-0163 -->

- [x] New Slide (Insert tab entry, same as Home) (slice 10, Insert section New Slide) <!-- req:slide-0164 -->
- [x] Table: insert via grid picker (rows × columns preview) (slice 10, 10×8 hover grid picker, slide-insert unit + slide-smoke) <!-- req:slide-0165 -->
- [x] Table: Insert Table dialog (exact rows/columns) (slice 10, exact rows/columns inputs) <!-- req:slide-0166 -->
- [x] Table: Draw Table (freeform grid drawing, eraser) (slice 10, drag border + divider clicks + eraser, unequal geometry PPTX round-trip) <!-- req:slide-0167 -->
- [x] Table: Excel spreadsheet embed (insert/edit embedded workbook) (slice 10, embedded sheet with formula evaluation; PPTX writes computed table, OLE container open) <!-- req:slide-0168 -->
- [x] Pictures: from device (all common image formats, multi-select) (slice 10, multi-select, aspect fit + cascade) <!-- req:slide-0169 -->
- [x] Pictures: stock images library (search, categories, licence-safe) (slice 10, built-in generated licence-safe catalogue, search + categories) <!-- req:slide-0170 -->
- [x] Pictures: online pictures search (Bing, Creative Commons filter) (slice 10, Openverse Creative Commons server search; Bing needs-key stated in-app) <!-- req:slide-0171 -->
- [ ] Pictures: icons-as-pictures / insert from cloud (OneDrive/SharePoint) (slice 10: built-in icon catalogue inserts as pictures; cloud needs a Microsoft account connection, stated in-app) <!-- req:slide-0172 -->
- [x] Screenshot: full window gallery, screen clipping region capture (slice 10, display-media capture + drag-region clipping; OS picker chooses window) <!-- req:slide-0173 -->
- [x] Photo album: create from images (layout, frame shape, captions, order, rotate, contrast/brightness, B&W) (slice 10, 1/2/4 per slide, frame, captions, reorder, rotate, corrections) <!-- req:slide-0174 -->
- [x] Image placeholder insert + replace picture keeping crop/format (slice 10, placeholder + replace keeps geometry/crop/frame, PPTX srcRect round-trip) <!-- req:slide-0175 -->

### 3.2 Illustrations: Shapes, Icons, SmartArt, Charts <!-- req:slide-0176 -->

- [x] Shapes gallery (full set, see §13) (slice 8 gallery, slice 12 Illustrations search entry) <!-- req:slide-0177 -->
- [x] Icons: library search, categories, insert as SVG shape, recolour (slice 12: 36-icon categorised library, first-class icon shape, PPTX SVG round-trip) <!-- req:slide-0178 -->
- [ ] 3D Models: from device, from online sources (see §17) <!-- req:slide-0179 -->
- [x] SmartArt: gallery by category (list, process, cycle, hierarchy, relationship, matrix, pyramid, picture) (slice 12: 16 layouts, editable items, PPTX preset-shape export; graphic-frame SmartArt open §16) <!-- req:slide-0180 -->
- [x] Chart: gallery (column, line, pie, bar, area, scatter, map, stock, surface, radar, treemap, sunburst, histogram, box & whisker, waterfall, funnel, combo) (slice 12: 18-type gallery, canvas renders 15, stock/surface/map status-noted §15, PPTX native/nearest type) <!-- req:slide-0181 -->
- [x] Chart data editor (embedded Excel sheet, see §15) (slice 12: tab-separated category×series grid, add category/series; full sheet object §15) <!-- req:slide-0182 -->

### 3.3 Links <!-- req:slide-0183 -->

- [x] Hyperlink: to web page / email address (slice 12, unsafe schemes refused) <!-- req:slide-0184 -->
- [x] Hyperlink: to place in this document (slide picker, custom show) (slice 12) <!-- req:slide-0185 -->
- [x] Hyperlink: to file / create new document (slice 12; file follow reported, never silent) <!-- req:slide-0186 -->
- [x] Hyperlink ScreenTip text, edit/remove hyperlink, follow Ctrl+click (slice 12; PPTX tooltip round-trip) <!-- req:slide-0187 -->
- [ ] Action settings: mouse click / mouse over → hyperlink, run program, run macro, play sound, OLE action (slice 12: recorded + hover/click hyperlink follow; run/macro/OLE never executed — security, sound playback §3.6) <!-- req:slide-0188 -->
- [x] Zoom links: Slide Zoom, Section Zoom, Summary Zoom (see §11) (slice 12: insert + present jump/return) <!-- req:slide-0189 -->
- [x] Bookmark / named slide linking (slice 12: slide bookmark + section fields) <!-- req:slide-0190 -->

### 3.4 Comments <!-- req:slide-0191 -->

- [x] New comment on slide / selected object / text range (slice 13, slide-smoke) <!-- req:slide-0192 -->
- [x] Comment thread reply, resolve/reopen, delete (see §22) (slice 13, slide-smoke) <!-- req:slide-0193 -->

### 3.5 Text <!-- req:slide-0194 -->

- [x] Text Box: draw horizontal / vertical text box (slice 13, slide-smoke) <!-- req:slide-0195 -->
- [x] Header & Footer dialog (slide: date/time, footer, slide number, don't show on title; notes/handouts variants) (slice 13, slide-smoke; notes/handout variants recorded on deck) <!-- req:slide-0196 -->
- [x] WordArt gallery + WordArt styles (slice 13, slide-smoke) <!-- req:slide-0197 -->
- [x] Date & Time insert (fixed vs auto-update, calendar types, language) (slice 13, slide-smoke) <!-- req:slide-0198 -->
- [x] Slide Number placeholder insert (slice 13, slide-smoke) <!-- req:slide-0199 -->
- [x] Object: insert embedded/linked OLE object (create new / from file, icon display) (slice 13, slide-smoke) <!-- req:slide-0200 -->
- [x] Equation: built-in equations gallery, insert new equation (slice 13, slide-smoke) <!-- req:slide-0201 -->
- [x] Equation editor: structures (fractions, scripts, radicals, integrals, matrices, accents, limits, operators, brackets, functions) (slice 13, slide-smoke) <!-- req:slide-0202 -->
- [ ] Equation: professional/linear format, ink equation recognition (slice 13: linear→professional Unicode conversion; ink recognition status-only, needs recogniser decision) <!-- req:slide-0203 -->
- [x] Symbol dialog (font, subset, character code, insert, recent symbols) (slice 13, slide-smoke) <!-- req:slide-0204 -->
- [x] Emoji / special characters insert (slice 13, slide-smoke) <!-- req:slide-0205 -->

### 3.6 Media: Audio / Video <!-- req:slide-0206 -->

- [x] Video: from device (mp4/mov/wmv/avi etc.), online video embed (YouTube etc.) (slice 14, slide-smoke; wmv/avi classified needs-conversion) <!-- req:slide-0207 -->
- [ ] Video: stock videos library (slice 14: category catalogue + search, provider not connected) <!-- req:slide-0208 -->
- [x] Audio: from device, record audio clip in-place (slice 14, slide-smoke) <!-- req:slide-0209 -->
- [x] Audio/video playback controls on slide (play/pause, seek, volume, mute, fullscreen) (slice 14, slide-smoke) <!-- req:slide-0210 -->
- [x] Media trim (start/end), fade in/out (slice 14, slide-smoke) <!-- req:slide-0211 -->
- [ ] Media poster frame (current frame / image / reset) (slice 14: poster image + reset; current-frame capture open) <!-- req:slide-0212 -->
- [ ] Playback options: start on click / automatically / in click sequence, loop, rewind after playing, hide when not playing, play across slides, volume (slice 14: all fields + playback plan, autoplay/loop/mute wired; hide/across-slides present-mode enforcement open) <!-- req:slide-0213 -->
- [x] Captions/subtitles for media: insert caption file (WebVTT), show/hide (slice 14, slide-smoke) <!-- req:slide-0214 -->
- [x] Alt text for media (see §18) (slice 14, slide-smoke) <!-- req:slide-0215 -->
- [x] Screen Recording: select area, record pointer/audio, insert recording as video (slice 14: browser area picker + audio, inserted as video shape) <!-- req:slide-0216 -->
- [ ] Cameo: live camera feed placeholder, camera preview, effects, shape/format of cameo (slice 14: placeholder + shape/effect fields; live preview stream open) <!-- req:slide-0217 -->
- [x] Animated GIF insert + playback, SVG insert + convert to shape (slice 14, slide-smoke) <!-- req:slide-0218 -->
- [x] Linked vs embedded media management (file size, break links) (slice 14, slide-smoke) <!-- req:slide-0219 -->

## 4. Draw <!-- req:slide-0220 -->

- [x] Drawing tools: pen (colour, thickness), highlighter, pencil (slice 11, slide-smoke) <!-- req:slide-0221 -->
- [x] Eraser: stroke eraser, point eraser, erase all ink on slide (slice 11, slide-smoke) <!-- req:slide-0222 -->
- [x] Lasso select ink strokes; move/resize/delete ink (slice 11, slide-smoke) <!-- req:slide-0223 -->
- [x] Ruler tool (on-canvas, rotate, draw straight lines against edge, degrees) (slice 11, slide-smoke) <!-- req:slide-0224 -->
- [x] Ink to Shape (recognise freeform → geometric shape) (slice 11, slide-smoke) <!-- req:slide-0225 -->
- [ ] Ink to Text (handwriting recognition) <!-- req:slide-0226 -->
- [ ] Ink to Math (handwritten equation → typeset equation) <!-- req:slide-0227 -->
- [x] Ink Replay (replay strokes, pause/speed) (slice 11, slide-smoke) <!-- req:slide-0228 -->
- [x] Draw with touch / stylus / mouse toggle; pressure sensitivity, tilt (slice 11, slide-smoke) <!-- req:slide-0229 -->
- [x] Ink colour picker, thickness presets, custom pen sets, add/remove pen (slice 11, slide-smoke) <!-- req:slide-0230 -->
- [x] Convert ink to freeform shape objects for formatting (slice 11, slide-smoke) <!-- req:slide-0231 -->
- [ ] Ink annotations during slideshow saved/kept/discarded prompt <!-- req:slide-0232 -->
- [x] Ink formatting: colour, width, transparency, line style after drawing (slice 11, slide-smoke) <!-- req:slide-0233 -->
- [x] Freeform shape drawing (polygon / scribble / curve) — also Insert > Shapes (slice 11, slide-smoke) <!-- req:slide-0234 -->
- [ ] Edit points of freeform / shape (add/delete point, smooth/corner, Bezier handles) <!-- req:slide-0235 -->
- [x] Touch mode toggle (larger ribbon spacing) (slice 11, slide-smoke) <!-- req:slide-0236 -->

## 5. Design <!-- req:slide-0237 -->

- [x] Themes gallery (built-in themes with live slide preview) (slice 15: 12 themes + custom, mini-slide previews, slide-smoke) <!-- req:slide-0238 -->
- [x] Browse for themes (`.thmx` / `.potx`), save current theme (slice 15: server unzip + theme XML parse, theme XML download, custom themes on deck) <!-- req:slide-0239 -->
- [x] Variants gallery (colour/font/effect variants of current theme) (slice 15) <!-- req:slide-0240 -->
- [x] Variant: colours picker + customise colours (12 theme colours dialog) (slice 15: 12 slots dk1..folHlink) <!-- req:slide-0241 -->
- [x] Variant: fonts picker + customise fonts (heading/body, scripts) (slice 15) <!-- req:slide-0242 -->
- [x] Variant: effects picker (line/fill effect styles) (slice 15: none/subtle/moderate/intense recorded on theme) <!-- req:slide-0243 -->
- [x] Variant: background styles gallery (slice 15: light/dark/accent/gradient/pattern) <!-- req:slide-0244 -->
- [x] Slide Size: standard 4:3, widescreen 16:9, widescreen 16:10 (slice 2, slide-smoke) <!-- req:slide-0245 -->
- [x] Slide Size: custom width/height, orientation portrait/landscape, maximize/fit on resize prompt (slice 15: maximize/fit/none geometry scaling) <!-- req:slide-0246 -->
- [x] Slide Size: presets (A4, Letter, banner, overhead, 35mm, custom shows sizes) (slice 15: 12 presets) <!-- req:slide-0247 -->
- [x] Format Background pane: solid fill (colour, transparency) (slice 15) <!-- req:slide-0248 -->
- [x] Format Background: gradient fill (stops, type, direction, angle) (slice 15) <!-- req:slide-0249 -->
- [x] Format Background: picture/texture fill (file, clipboard, texture, tiling offsets/scale, alignment) (slice 15: file + named textures; clipboard paste open) <!-- req:slide-0250 -->
- [x] Format Background: pattern fill (pattern, foreground/background) (slice 15) <!-- req:slide-0251 -->
- [x] Hide background graphics toggle (per slide) (slice 15: backgroundGraphic shapes) <!-- req:slide-0252 -->
- [x] Apply background to all slides (slice 2, slide-smoke) <!-- req:slide-0253 -->
- [x] Reset slide background to theme (slice 15) <!-- req:slide-0254 -->
- [ ] Design Ideas pane (AI layout suggestions, apply, dismiss, refresh) (slice 15: rule-based suggestions with apply/dismiss/refresh; AI provider not faked) <!-- req:slide-0255 -->
- [x] Designer: title/section/closing slide suggestions, picture layout suggestions (slice 15) <!-- req:slide-0256 -->
- [x] Theme applied to selected slides vs all slides (right-click apply scope) (slice 15: scope picker, per-slide override) <!-- req:slide-0257 -->
- [ ] Multiple slide masters / themes in one presentation preserved (slice 15: per-slide theme override preserved in model; PPTX export single theme, §12/§23) <!-- req:slide-0258 -->

## 6. Transitions <!-- req:slide-0259 -->

- [x] Transition gallery: None (slice 2, slide-smoke) <!-- req:slide-0260 -->
- [x] Subtle: Fade, Push, Wipe, Split, Reveal, Random Bars, Shape, Uncover, Cover, Flash Once, Appear, Cut (slice 16: full gallery, CSS plan, pptx round-trip) <!-- req:slide-0261 -->
- [ ] Exciting: Morph (see §17), Dissolve, Checkerboard, Blinds, Clock, Ripple, Honeycomb, Glitter, Vortex, Shred, Switch, Flip, Gallery, Cube, Doors, Box, Zoom, Ferris Wheel, Conveyor, Rotate, Window, Orbit, Pan, Dynamic Content (slice 16: all kinds in gallery + present CSS + pptx elements; Morph interpolation §17, Dynamic Content placeholder animation open) <!-- req:slide-0262 -->
- [x] Effect Options per transition (direction, from edge, shape, horizontal/vertical, through black, etc.) (slice 16: per-kind option spec, pruned on normalize) <!-- req:slide-0263 -->
- [x] Preview transition (play, auto-preview on apply) (slice 16) <!-- req:slide-0264 -->
- [x] Timing: duration (seconds, spinner) (slice 2, slide-smoke) <!-- req:slide-0265 -->
- [x] Timing: sound (built-in sounds, other sound file, loop until next sound) (slice 16: synthesised built-ins, custom file, loop honoured in present) <!-- req:slide-0266 -->
- [x] Timing: advance on mouse click toggle (slice 2, slide-smoke) <!-- req:slide-0267 -->
- [x] Timing: advance after time (auto-advance) (slice 2, slide-smoke) <!-- req:slide-0268 -->
- [x] Apply To All slides (slice 2, slide-smoke) <!-- req:slide-0269 -->
- [x] Per-slide transition stored; thumbnail star indicator; sorter view transition icons (slice 16: star + sorter summary label) <!-- req:slide-0270 -->
- [x] Transition on section / first slide behaviour with Morph pairing (slice 16: apply-to-section, pairing report, first-slide note) <!-- req:slide-0271 -->
- [ ] Dynamic Content transitions animate placeholders vs whole slide (slice 16: scope recorded, whole-slide render) <!-- req:slide-0272 -->
- [x] Remove transition; transition painter/copy timing between slides (slice 16: painter + double-click lock) <!-- req:slide-0273 -->
- [x] Reduced-motion / performance fallback for heavy transitions (slice 16: deck toggle + prefers-reduced-motion, heavy → 300ms fade) <!-- req:slide-0274 -->
- [ ] Transition round-trip fidelity (see §23) (slice 16: all kinds map to DrawingML elements + parse back, Morph p14 extension, sound name; custom sound media part §23) <!-- req:slide-0275 -->

## 7. Animations <!-- req:slide-0276 -->

### 7.1 Effect catalogue <!-- req:slide-0277 -->

- [x] Entrance: Appear, Fade, Fly In, Float In, Split, Wipe, Shape, Wheel, Random Bars, Grow & Turn, Zoom, Swivel, Bounce, Peek In, Plus, Stretch, Strips, Wedge, Box, Checkerboard, Circle, Crawl In, Diamond, Dissolve In, Flash Once, Pinwheel, Rise Up, Spiral In, Basic Zoom, Faded Zoom, Ascend, Center Revolve, Ease In, Faded Swivel, Sling, Thread, Unfold, Boomerang, Bounce (exciting set), Credits, Curve Up, Glide, Movie Credits, Waterfall, Wind, etc. — full PowerPoint catalogue (slice 2: Appear/Fade/Fly In/Zoom/Wipe, pptx timing round-trip) (slice 17) <!-- req:slide-0278 -->
- [x] Emphasis: Pulse, Color Pulse, Teeter, Grow/Shrink, Spin, Transparency, Object Color, Complement Color, Line Color, Fill Color, Darken, Desaturate, Lighten, Grow With Color, Vertical Grow, Wave, Shimmer, Brush On Color/Underline, Complementary Color 2, Contrasting Color, Flash Once (emphasis), Flicker, Grow/Shrink variants, Wave variants — full catalogue (slice 17) <!-- req:slide-0279 -->
- [x] Exit: Disappear, Fade, Fly Out, Float Out, Split, Wipe, Shape, Wheel, Random Bars, Shrink & Turn, Zoom, Swivel, Bounce, Peek Out, Plus, Stretch, Strips, Wedge, Box, Checkerboard, Circle, Crawl Out, Diamond, Dissolve Out, Flash Once, Pinwheel, Sink Down, Spiral Out, Basic Zoom, Faded Zoom, Descend, Center Revolve, Ease Out, Faded Swivel, Sling, Thread, Fold, Boomerang, Bounce, Curve Down, Glide, Waterfall, Wind — full catalogue (slice 17) <!-- req:slide-0280 -->
- [x] Motion Paths: Lines, Arcs, Turns, Shapes (circle, square, trapezoid, heart, etc.), Loops, Custom Path drawing (slice 17) <!-- req:slide-0281 -->
- [x] Motion path editing: edit points, reverse path direction, open/close path, origin locked/unlocked (slice 17) <!-- req:slide-0282 -->
- [x] Add Animation gallery (entrance/emphasis/exit/paths, More Effects dialog with categories basic/subtle/moderate/exciting) (slice 17) <!-- req:slide-0283 -->
- [x] Change animation effect preserving timing (slice 17) <!-- req:slide-0284 -->
- [x] Remove animation (selected / all on object / all on slide) (slice 17) <!-- req:slide-0285 -->
- [x] Animation Painter (copy animation to other objects, double-click lock) (slice 17) <!-- req:slide-0286 -->

### 7.2 Effect options & timing <!-- req:slide-0287 -->

- [x] Effect Options per effect (direction, sequence: as one object / all at once / by word / by letter, shape, etc.) (slice 17) <!-- req:slide-0288 -->
- [ ] Text animation: group text by 1st/2nd/… level paragraphs, automatically after (slice 17: modelled in engine — units/trigger/copy ops; present renders whole-object, sub-shape timing §23) <!-- req:slide-0289 -->
- [ ] Chart animation: as one object / by series / by category / by element in series/category (slice 17: modelled in engine — units/trigger/copy ops; present renders whole-object, sub-shape timing §23) <!-- req:slide-0290 -->
- [ ] SmartArt animation: one object / all at once / one by one / level by level (slice 17: modelled in engine — units/trigger/copy ops; present renders whole-object, sub-shape timing §23) <!-- req:slide-0291 -->
- [x] Start: On Click, With Previous, After Previous (slice 2, slide-smoke) <!-- req:slide-0292 -->
- [x] Duration, delay (spinner + custom) (slice 17) <!-- req:slide-0293 -->
- [x] Move earlier / later in sequence (reorder) (slice 17) <!-- req:slide-0294 -->
- [x] Effect dialog: enhancement (sound, after animation: don't dim / dim / hide after / hide on next click, dim colour) (slice 17) <!-- req:slide-0295 -->
- [x] Effect dialog: timing (start, delay, duration, repeat: count / until next click / until end of slide, rewind when done, triggers) (slice 17) <!-- req:slide-0296 -->
- [x] Effect dialog: text animation tab (group text, animate attached shape, in reverse order) (slice 17) <!-- req:slide-0297 -->
- [x] Smooth start/end, bounce end (motion paths / fly effects) (slice 17) <!-- req:slide-0298 -->
- [x] Auto-reverse toggle (slice 17) <!-- req:slide-0299 -->
- [ ] Timing bar drag in Animation Pane (delay/duration visually) (slice 17: modelled in engine — units/trigger/copy ops; present renders whole-object, sub-shape timing §23) <!-- req:slide-0300 -->

### 7.3 Animation Pane, triggers, preview <!-- req:slide-0301 -->

- [x] Animation Pane: list grouped by click sequence, effect icons, object names (slice 17) <!-- req:slide-0302 -->
- [x] Animation Pane: play from selected, play all, stop (slice 17) <!-- req:slide-0303 -->
- [ ] Animation Pane: expand/collapse grouped effects, advanced timeline (slice 17: modelled in engine — units/trigger/copy ops; present renders whole-object, sub-shape timing §23) <!-- req:slide-0304 -->
- [x] Animation Pane: rename object via Selection Pane reflected in pane (slice 17) <!-- req:slide-0305 -->
- [x] Numbered animation tags on slide objects (click sequence numbers) (slice 17) <!-- req:slide-0306 -->
- [x] Triggers: start effect on click of object (bookmark triggers for media) (slice 17) <!-- req:slide-0307 -->
- [ ] Triggers: start effect on bookmark in audio/video (slice 17: modelled in engine — units/trigger/copy ops; present renders whole-object, sub-shape timing §23) <!-- req:slide-0308 -->
- [x] Preview animations (current slide / from selected effect) (slice 17) <!-- req:slide-0309 -->
- [x] Animation during slideshow: click advance, keyboard advance, auto timings (slice 17) <!-- req:slide-0310 -->
- [ ] Copy animations between slides/presentations via paste (slice 17: modelled in engine — units/trigger/copy ops; present renders whole-object, sub-shape timing §23) <!-- req:slide-0311 -->

## 8. Slide Show <!-- req:slide-0312 -->

- [x] Start: From Beginning (F5), From Current Slide (Shift+F5) (slice 2, slide-smoke) <!-- req:slide-0313 -->
- [ ] Start: Present in Teams / present online (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0314 -->
- [x] Custom Slide Show: create named show (slide subset/order), edit, copy, remove, show (slice 18) <!-- req:slide-0315 -->
- [x] Set Up Slide Show: presented by speaker (full screen) / browsed by individual (window) / browsed at kiosk (full screen, loop, Esc only) (slice 18) <!-- req:slide-0316 -->
- [x] Set Up: show options (loop continuously until Esc, show without narration, show without animation, disable hardware graphics acceleration) (slice 18) <!-- req:slide-0317 -->
- [x] Set Up: show slides all / from-to range / custom show (slice 18) <!-- req:slide-0318 -->
- [x] Set Up: advance slides manually / using timings if present (slice 18) <!-- req:slide-0319 -->
- [x] Set Up: multiple monitors (show on, presenter view toggle, resolution) (slice 18) <!-- req:slide-0320 -->
- [x] Hide Slide (excluded from show, still navigable by hyperlink/number) (slice 18) <!-- req:slide-0321 -->
- [x] Rehearse Timings: timer toolbar, pause, restart, next, slide/total time, keep/discard timings (slice 18) <!-- req:slide-0322 -->
- [ ] Record Slide Show entry (see §9) (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0323 -->
- [x] Play narrations / use timings / show media controls toggles (slice 18) <!-- req:slide-0324 -->
- [x] Monitor / display selection, swap presenter and slideshow views (slice 18) <!-- req:slide-0325 -->
- [x] Presenter View: current slide, next slide preview, notes, timer/clock, slide thumbnails grid (slice 18) <!-- req:slide-0326 -->
- [x] Presenter View: pen/laser/highlighter tools, eraser, black/white screen (slice 18) <!-- req:slide-0327 -->
- [x] Presenter View: zoom into slide (magnifier), see-all-slides grid, return (slice 18) <!-- req:slide-0328 -->
- [x] Presenter View: captions/subtitles toggle, language, caption position (slice 18) <!-- req:slide-0329 -->
- [x] Presenter View: audience view controls, end show, taskbar / show other apps (slice 18) <!-- req:slide-0330 -->
- [x] Slideshow navigation: click, arrows, PageUp/Down, space, Enter, mouse wheel, touch swipe, pen click (slice 18) <!-- req:slide-0331 -->
- [x] Slideshow: type slide number + Enter to jump; right-click menu (next/previous, see all slides, zoom, pen, screen, captions, end) (slice 18) <!-- req:slide-0332 -->
- [x] Slideshow: laser pointer (Ctrl+click hold), pen (Ctrl+P), highlighter, arrow (Ctrl+A), eraser (Ctrl+E), hide pointer (Ctrl+H/U) (slice 18) <!-- req:slide-0333 -->
- [x] Slideshow: black screen (B/.), white screen (W/,), pause (S/+), resume (slice 18) <!-- req:slide-0334 -->
- [x] Slideshow: ink annotations keep/discard on exit (slice 18) <!-- req:slide-0335 -->
- [ ] Slideshow: media controls on hover, volume, seek; action buttons / hyperlinks / triggers / Zoom return (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0336 -->
- [ ] Subtitles: live captions from speech (microphone), subtitle language, spoken language, more options (position, font size/style) (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0337 -->
- [ ] Captions for embedded media during show (see §3.6) (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0338 -->
- [ ] Cameo live camera during presentation (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0339 -->
- [ ] Slide show on second screen without presenter view; mirrored display handling (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0340 -->
- [ ] Reading view as lightweight show (see §11) (slice 18: partial — see .agents/requirements/slide-show.md) <!-- req:slide-0341 -->
- [x] Accessibility during show: screen reader announcements, keyboard-only navigation (slice 18) <!-- req:slide-0342 -->


## 9. Record <!-- req:slide-0343 -->

- [x] Record tab: Record Slide Show (from beginning / from current slide) (slice 19) <!-- req:slide-0344 -->
- [x] Recording studio: camera preview, microphone, speaker notes visible (slice 19) <!-- req:slide-0345 -->
- [x] Record narration per slide, retake, clear narration on slide / all slides (slice 19) <!-- req:slide-0346 -->
- [x] Record timings, clear timings on slide / all slides (slice 19) <!-- req:slide-0347 -->
- [x] Record ink / laser pointer strokes with narration (slice 19) <!-- req:slide-0348 -->
- [x] Teleprompter view for notes while recording (slice 19) <!-- req:slide-0349 -->
- [x] Pause/resume/stop recording; slide advance while recording (slice 19) <!-- req:slide-0350 -->
- [x] Export recording to video (quality 1080p/720p/480p, use recorded timings/narrations, seconds per slide) (slice 19) <!-- req:slide-0351 -->
- [ ] Export to MP4 / WMV; export progress + cancel (slice 19: partial — MP4/WebM by browser codec, WMV recorded in plan only, see .agents/requirements/slide-record.md) <!-- req:slide-0352 -->
- [ ] Screenshot / screen recording entry (see §3.1, §3.6) (slice 19: partial — screen recording entry built, screenshot stays §3) <!-- req:slide-0353 -->
- [x] Audio recording insert (see §3.6) (slice 19) <!-- req:slide-0354 -->
- [x] Cameo recording: record with camera overlay into video export (slice 19) <!-- req:slide-0355 -->
- [ ] Captions generated from recorded narration (transcription, edit captions) (slice 19: partial — browser speech recognition / typed transcript, cue editing built) <!-- req:slide-0356 -->
- [x] Save recording as presentation with embedded narrations/timings (slice 19) <!-- req:slide-0357 -->
- [ ] Publish recording to Stream / SharePoint / OneDrive (where applicable) (slice 19: partial — publish target recorded, no Microsoft account integration) <!-- req:slide-0358 -->

## 10. Review <!-- req:slide-0359 -->

- [ ] Spelling check (F7): dialog, ignore once/all, add to dictionary, change/change all, AutoCorrect entry (slice 20: partial — built-in dictionary + suggestions, ignore/add/change/AutoCorrect built, see .agents/requirements/slide-review.md) <!-- req:slide-0360 -->
- [ ] Thesaurus (Shift+F7): synonyms, antonyms, look up, insert (slice 20: partial — built-in thesaurus, insert/replace built) <!-- req:slide-0361 -->
- [x] Word count / slide count statistics (words, characters, paragraphs, slides, notes) (slice 20) <!-- req:slide-0362 -->
- [x] Accessibility checker pane: errors/warnings/tips, fix suggestions, keep checker running (slice 20) <!-- req:slide-0363 -->
- [x] Accessibility: alt text editor entry, reading order pane entry, captions check (slice 20) <!-- req:slide-0364 -->
- [ ] Smart Lookup / Insights pane (definitions, web search) — Remaining: slice 20: partial — local glossary definitions + web search entry, no Insights service. Implemented part: or documented omission <!-- req:slide-0365 -->
- [ ] Translate: selection / whole presentation, language pair, insert translation (slice 20: partial — built-in glossary EN/CS/SK/DE/FR/ES, selection/deck/insert built) <!-- req:slide-0366 -->
- [x] Language: set proofing language for selection, detect language automatically (slice 20) <!-- req:slide-0367 -->
- [x] New Comment, Delete comment, Previous/Next comment navigation (slice 20) <!-- req:slide-0368 -->
- [x] Show Comments pane toggle (slice 20) <!-- req:slide-0369 -->
- [ ] Compare: merge/combine another presentation, revisions pane (insertions, deletions, formatting, slide changes), accept/reject change, accept/reject all (slice 20: partial — deck-JSON compare + revisions accept/reject built, PPTX via import first) <!-- req:slide-0370 -->
- [x] End Review (accept all, stop tracking merged changes) (slice 20) <!-- req:slide-0371 -->
- [x] Ink annotations review: hide ink, delete ink (slice 20) <!-- req:slide-0372 -->
- [ ] Restrict Editing / block authors (co-authoring presence locks, see §22) (slice 20: partial — deck-level blocked authors, presence locks stay §22) <!-- req:slide-0373 -->
- [x] Proofing options entry (grammar, contextual spelling, repeated words) (slice 20) <!-- req:slide-0374 -->
- [ ] Editor pane: spelling, grammar, clarity, conciseness, formality suggestions with scores (slice 20: partial — rule-based checks + scores built, no cloud Editor service) <!-- req:slide-0375 -->
- [x] Check compatibility / inspect document entries (see §1) (slice 20) <!-- req:slide-0376 -->

## 11. View <!-- req:slide-0377 -->

### 11.1 Presentation views <!-- req:slide-0378 -->

- [x] Normal view (thumbnails pane + slide canvas + notes pane) (slice 2, slide-smoke) <!-- req:slide-0379 -->
- [ ] Outline view (title/body text outline, promote/demote, move up/down, show formatting, collapse/expand levels, collapse all) (slice 21: partial — outline engine + inspector list with promote/demote/move/collapse/show-formatting built; full shell outline surface pending) <!-- req:slide-0380 -->
- [ ] Slide Sorter view (grid thumbnails, zoom, drag reorder, multi-select, sections, transition/animation indicators, slide timings shown) (slice 2: grid + drag reorder + transition/hidden indicators) (slice 21: sorter summary + zoom + timing/animation/section indicators built on slice 2 grid) <!-- req:slide-0381 -->
- [ ] Notes Page view (slide image + notes placeholder, header/footer, page setup) (slice 21: partial — notes-page model + inspector rendering built; print surface §19) <!-- req:slide-0382 -->
- [ ] Reading view (windowed slideshow, navigation controls, Esc exit) (slice 21: partial — reading model with navigation/Esc built; windowed shell surface pending) <!-- req:slide-0383 -->
- [x] Slide Show view entry (see §8) (slice 21) <!-- req:slide-0384 -->
- [ ] Notes pane show/hide, resize, notes text formatting mini-toolbar (slice 21: show/hide + resize built; formatting mini-toolbar pending) <!-- req:slide-0385 -->
- [x] Comments pane show/hide (slice 21) <!-- req:slide-0386 -->

### 11.2 Master views <!-- req:slide-0387 -->

- [x] Slide Master view (see §12) (slice 22: Masters inspector section, layout thumbnails) <!-- req:slide-0388 -->
- [x] Handout Master view (see §12, §19) (slice 22: per-page + placeholders; print surface §19) <!-- req:slide-0389 -->
- [x] Notes Master view (see §12) (slice 22: slide-image/body/header placeholders) <!-- req:slide-0390 -->

### 11.3 Show / zoom / window <!-- req:slide-0391 -->

- [ ] Ruler toggle, gridlines toggle, guides toggle (smart guides, drawing guides) (slice 21: toggles persist on deck; canvas ruler/grid/guide overlays pending) <!-- req:slide-0392 -->
- [x] Guides: add horizontal/vertical guide, move, delete, colour, snap to grid/guides/shapes (slice 21) <!-- req:slide-0393 -->
- [x] Grid and Guides dialog: snap settings, grid spacing, display grid on screen, default for new presentations (slice 21) <!-- req:slide-0394 -->
- [x] Notes toggle, comments toggle in status bar (slice 21) <!-- req:slide-0395 -->
- [x] Zoom slider + percentage, zoom dialog (fit, 50/66/100/200%, custom) (slice 21) <!-- req:slide-0396 -->
- [x] Fit slide to current window (Ctrl+Shift+J equivalent), zoom to selection (slice 21) <!-- req:slide-0397 -->
- [ ] Colour/Grayscale: colour, grayscale, black and white (preview + print settings per object) (slice 21: partial — colour mode + per-object settings + CSS-filter preview built; print RIP §19) <!-- req:slide-0398 -->
- [x] Grayscale/B&W object settings: automatic, grayscale, light grayscale, inverse, black, white, black with grayscale fill, etc. (slice 21) <!-- req:slide-0399 -->
- [ ] Arrange windows (cascade/tile), split, move splitter <!-- req:slide-0400 -->
- [ ] Switch windows (multiple presentations open) <!-- req:slide-0401 -->
- [x] Macros dialog entry (see §21) (slice 21) <!-- req:slide-0402 -->
- [ ] Status bar: slide x of y, language, spellcheck icon, comments, view buttons, zoom, fit (slice 21: status-bar model + inspector preview built; shell status-bar adoption pending) <!-- req:slide-0403 -->
- [ ] Ribbon display options: auto-hide, show tabs, show tabs and commands; ribbon collapse (Ctrl+F1) (slice 21: setting persists on deck; shell chrome adoption pending) <!-- req:slide-0404 -->
- [ ] Quick Access Toolbar show/hide/position (see §1) (slice 21: position setting persists on deck; shell adoption §1) <!-- req:slide-0405 -->
- [ ] Task panes: docking, pinning, resizing, closing (Selection, Animation, Format, etc.) (slice 21: dock setting persists on deck; shell pane adoption pending) <!-- req:slide-0406 -->
- [ ] Dark mode / Office theme (colourful, dark grey, black, white, system) without altering slide colours (slice 21: theme setting persists on deck; shell adoption pending) <!-- req:slide-0407 -->

### 11.4 Sections & Zoom <!-- req:slide-0408 -->

- [x] Add Section (before selected slide), rename section, remove section (keep slides), remove section and slides (slice 21) <!-- req:slide-0409 -->
- [x] Collapse/expand section in thumbnail pane and sorter; collapse all / expand all (slice 21) <!-- req:slide-0410 -->
- [x] Move section up/down (slides move with it), drag section to reorder (slice 21) <!-- req:slide-0411 -->
- [ ] Section header context menu, section slide count (slice 21: section slide count built; header context menu pending) <!-- req:slide-0412 -->
- [ ] Summary Zoom: create from sections (summary slide, thumbnails, return to zoom, zoom transition, background, duration) (slice 12 insert + slice 21 zoom-link inventory; summary-slide generation pending) <!-- req:slide-0413 -->
- [ ] Section Zoom: insert, link to section, return to zoom, zoom transition, change image, background fill (slice 12 insert + slice 21 inventory; change-image/background pending) <!-- req:slide-0414 -->
- [ ] Slide Zoom: insert one/multiple, return to zoom, zoom transition, change image, background fill, alt text (slice 12 insert + slice 21 inventory; change-image/background pending) <!-- req:slide-0415 -->
- [ ] Zoom thumbnail formatting (crop, shape, border, effects, reflection) <!-- req:slide-0416 -->
- [ ] Zoom navigation during slideshow (click → section/slide, return behaviour) <!-- req:slide-0417 -->

## 12. Slide Layouts, Masters & Themes <!-- req:slide-0418 -->

- [x] Slide Master view: master slide + layout thumbnails, edit master placeholders (slice 22, slide-masters unit + smoke) <!-- req:slide-0419 -->
- [ ] Slide Master view: master slide + layout thumbnails, edit master placeholders: remaining part — Remaining: inspector surface, shell master canvas pending <!-- req:slide-0701 -->
- [x] Insert Slide Master, insert Layout, duplicate layout, delete master/layout, rename master/layout (slice 22) <!-- req:slide-0420 -->
- [x] Master placeholders: title, body (levels 1–9), date, footer, slide number; insert placeholder types (content, text, picture, chart, table, SmartArt, media, online image) (slice 22: 13 placeholder types, body level styles 1–9) <!-- req:slide-0421 -->
- [x] Layout placeholders: insert/remove/reposition, placeholder prompt text editing (slice 22) <!-- req:slide-0422 -->
- [x] Preserve master (prevent auto-deletion), master title style / text styles (slice 22) <!-- req:slide-0423 -->
- [x] Themes in master view: theme gallery, colours, fonts, effects, background styles (slice 22 + slice 15 Design) <!-- req:slide-0424 -->
- [x] Slide size in master view; page setup (slice 22: presets in Masters section, resize engine slice 15) <!-- req:slide-0425 -->
- [x] Close Master view; changes propagate to slides using master/layout (slice 22: propagate + apply master/layout; view mode slice 21) <!-- req:slide-0426 -->
- [x] Built-in layouts: Title Slide, Title and Content, Section Header, Two Content, Title Only, Blank, Content with Caption, Picture with Caption, Title and Vertical Text, Vertical Title and Text, Comparison, etc. (full set) (slice 22: all 11) <!-- req:slide-0427 -->
- [x] Layout reflow: switching layout keeps text/pictures, maps placeholders, no data loss (slice 22: surplus content kept, unit-verified) <!-- req:slide-0428 -->
- [x] Custom layout creation and reuse; layout shown/hidden in New Slide gallery (slice 22) <!-- req:slide-0429 -->
- [x] Multiple masters: apply master to selected slides, preserve unused masters, delete unused (slice 22: model + editor; multi-master PPTX parts §23) <!-- req:slide-0430 -->
- [x] Master shapes/background graphics hidden per slide (see §5) (slice 22 + slice 15 hide toggle) <!-- req:slide-0431 -->
- [x] Handout Master: placeholders (header, date, footer, page number), handout layout (slides per page), background, theme (slice 22; print rendering §19) <!-- req:slide-0432 -->
- [x] Notes Master: placeholders (slide image, body, header, date, footer, page number), background, theme (slice 22) <!-- req:slide-0433 -->
- [x] Edit theme colours/fonts/effects and save as `.thmx`; apply `.thmx` to presentation (slice 15 + slice 22 script fonts in theme XML) <!-- req:slide-0434 -->
- [x] Theme fonts: heading/body per script (Latin, East Asian, complex script) (slice 22: ea/cs theme XML round-trip) <!-- req:slide-0435 -->
- [x] Background styles 1–12 mapping to theme colours (slice 22) <!-- req:slide-0436 -->
- [x] Default text box / shape / line styles set from master (Set as Default) (slice 22: set from selected shape + engine apply) <!-- req:slide-0437 -->
- [x] Slide master bullet/numbering styles per level round-trip (slice 22 per-level model + bullet colour/size/indent, numbering style/start; PPTX master-part `txStyles` export/import, unit round-trip `slide-master-pptx.test.ts`; single master part, multi-master parts §23) <!-- req:slide-0438 -->

## 13. Shapes, Geometry, Fills & Effects <!-- req:slide-0439 -->

### 13.1 Geometry & editing <!-- req:slide-0440 -->

- [ ] Full shape catalogue: lines (line, arrow, double arrow, curve, freeform, scribble), rectangles (incl. rounded, snip, round same/diagonal corner), basic shapes (oval, triangle, pentagon, hexagon, octagon, cross, frame, etc.), block arrows, equation shapes, flowchart shapes, stars and banners, callouts — every PowerPoint preset geometry <!-- req:slide-0441 -->
- [ ] Draw shape with drag, Shift constrain (square/circle/45°), Ctrl draw from centre, Alt snap override <!-- req:slide-0442 -->
- [ ] Adjustment handles (yellow diamonds) per preset geometry, exact adjustment values <!-- req:slide-0443 -->
- [ ] Change Shape (replace geometry keeping size/format/text) <!-- req:slide-0444 -->
- [ ] Edit Points: add/delete point, smooth/straight/corner, open/close path, Bezier control handles <!-- req:slide-0445 -->
- [ ] Merge Shapes: union, combine, fragment, intersect, subtract <!-- req:slide-0446 -->
- [ ] Freeform convert to shape; shape to freeform <!-- req:slide-0447 -->
- [ ] Connectors: straight, elbow, curved; connector endpoints, glue to shape connection points, reroute, arrowheads <!-- req:slide-0448 -->
- [ ] Lines: begin/end arrow type/size, cap type, join type, compound type <!-- req:slide-0449 -->
- [ ] Position dialog/pane: horizontal/vertical position relative to slide, exact size, lock aspect ratio, rotation angle, scale height/width % relative to original <!-- req:slide-0450 -->
- [ ] Size & Properties pane: text box options (autofit, wrap, margins, columns, anchor, direction) <!-- req:slide-0451 -->
- [ ] Alt text pane entry per shape; decorative marking <!-- req:slide-0452 -->
- [ ] Selection Pane: list, rename, show/hide object, reorder z-order, multi-select <!-- req:slide-0453 -->
- [ ] Grouping: group, ungroup, regroup; edit inside group; group formatting vs member formatting <!-- req:slide-0454 -->
- [ ] Lock object (prevent move/format/delete, where supported) — or documented status <!-- req:slide-0455 -->
- [ ] Eyedropper: pick fill/outline/text colour from anywhere on slide <!-- req:slide-0456 -->
- [ ] Duplicate object (Ctrl+D), offset paste, repeat duplicate spacing <!-- req:slide-0457 -->

### 13.2 Fill, outline, effects <!-- req:slide-0458 -->

- [ ] Shape Styles gallery (theme style matrix: fill/line/effect presets) <!-- req:slide-0459 -->
- [ ] Solid fill: colour, transparency <!-- req:slide-0460 -->
- [ ] Gradient fill: presets, type (linear/radial/rectangular/path), direction, angle, stops (add/remove, position, colour, transparency, brightness), rotate with shape <!-- req:slide-0461 -->
- [ ] Picture/texture fill: file/clipboard/online, tile as texture, offsets, scale X/Y, alignment, mirror type, transparency <!-- req:slide-0462 -->
- [ ] Pattern fill: pattern catalogue, foreground/background colours <!-- req:slide-0463 -->
- [ ] No fill; background fill <!-- req:slide-0464 -->
- [ ] Outline: solid/gradient/picture/pattern/no line, colour, transparency, width, compound, dash, cap, join, arrows <!-- req:slide-0465 -->
- [ ] Shadow: presets, colour, transparency, size, blur, angle, distance <!-- req:slide-0466 -->
- [ ] Reflection: presets, transparency, size, blur, distance <!-- req:slide-0467 -->
- [ ] Glow: presets, colour, size, transparency <!-- req:slide-0468 -->
- [ ] Soft Edges: presets, size <!-- req:slide-0469 -->
- [ ] Bevel: top/bottom bevel type, width, height, contour colour/size, depth colour/size <!-- req:slide-0470 -->
- [ ] 3-D Format: material, lighting (type, angle), surface <!-- req:slide-0471 -->
- [ ] 3-D Rotation: presets, X/Y/Z rotation, perspective, distance from ground, keep text flat <!-- req:slide-0472 -->
- [ ] Text effects parity (see §2.3): fill, outline, shadow, reflection, glow, soft edges, bevel, 3-D rotation for text <!-- req:slide-0473 -->
- [ ] Picture formatting: corrections (sharpen/soften, brightness, contrast), colour (saturation, tone, recolour, transparent colour), artistic effects (full catalogue), crop (shape, aspect ratio, fill/fit, crop handles), compress pictures, change picture, reset picture & size, picture styles, border, layout options <!-- req:slide-0474 -->
- [ ] SVG graphics formatting: convert to shape, ungroup into paths, fill recolour per path <!-- req:slide-0475 -->
- [ ] Icon formatting: fill colour, outline, effects, convert to shape <!-- req:slide-0476 -->

## 14. Tables <!-- req:slide-0477 -->

- [ ] Insert table (grid, dialog, draw) — see §3.1 <!-- req:slide-0478 -->
- [ ] Table Styles gallery (light/medium/dark style families, theme variants) <!-- req:slide-0479 -->
- [ ] Table style options: header row, total row, banded rows, first column, last column, banded columns <!-- req:slide-0480 -->
- [ ] Shading: cell fill (theme/custom/picture/gradient/texture/no fill), eyedropper <!-- req:slide-0481 -->
- [ ] Borders: presets (all/inside/outside/top/bottom/left/right/diagonals), pen colour/weight/style, border painter <!-- req:slide-0482 -->
- [ ] Effects: cell bevel, shadow, reflection, glow, soft edges <!-- req:slide-0483 -->
- [ ] WordArt styles applied to cell text <!-- req:slide-0484 -->
- [ ] Draw Table / Eraser tools for custom cell splits <!-- req:slide-0485 -->
- [ ] Insert rows above/below, columns left/right; delete rows/columns/table <!-- req:slide-0486 -->
- [ ] Merge cells, split cells (rows/columns count) <!-- req:slide-0487 -->
- [ ] Cell size: exact height/width, distribute rows/columns evenly <!-- req:slide-0488 -->
- [ ] Table size: exact height/width, lock aspect, position (see §13.1) <!-- req:slide-0489 -->
- [ ] Alignment: horizontal/vertical cell alignment, text direction, cell margins (top/bottom/left/right presets + custom) <!-- req:slide-0490 -->
- [ ] Row height auto-grow with text; text autofit/wrap in cells; overflow behaviour <!-- req:slide-0491 -->
- [ ] Select table/row/column/cell; keyboard navigation (Tab next cell, Tab in last cell adds row) <!-- req:slide-0492 -->
- [ ] Copy/paste cells, rows, whole table; paste from Excel/Word as table vs picture vs embed <!-- req:slide-0493 -->
- [ ] Convert table to text / text to table — or documented status <!-- req:slide-0494 -->
- [ ] Table background fill; table-level alt text, title/description <!-- req:slide-0495 -->
- [ ] Header row repeat semantics in accessibility reading order <!-- req:slide-0496 -->
- [ ] Right-to-left table direction <!-- req:slide-0497 -->
- [ ] Table animation by row/column/object (where supported via grouping workaround parity) <!-- req:slide-0498 -->

## 15. Charts <!-- req:slide-0499 -->

- [ ] Insert chart all types (see §3.2) with sample data <!-- req:slide-0500 -->
- [ ] Chart data editor: embedded workbook grid, edit values/categories/series names, add/remove rows/columns, switch row/column <!-- req:slide-0501 -->
- [ ] Edit data in full spreadsheet app; linked external workbook data, refresh, break link <!-- req:slide-0502 -->
- [ ] Select Data dialog: series list, add/edit/remove series, category axis labels, hidden/empty cells handling, show #N/A as empty <!-- req:slide-0503 -->
- [ ] Change chart type (per chart and per series for combo), combo chart secondary axis <!-- req:slide-0504 -->
- [ ] Quick Layout gallery, chart styles gallery, change colours (colourful/monochromatic palettes) <!-- req:slide-0505 -->
- [ ] Chart elements: chart title, axis titles, legend, data labels, data table, error bars, gridlines, trendline, axes show/hide <!-- req:slide-0506 -->
- [ ] Data labels: inside/outside/centre/best fit, show value/category/series/percentage/legend key, leader lines, number format, separator <!-- req:slide-0507 -->
- [ ] Axis formatting: bounds (min/max), units (major/minor), display units, log scale, reverse, crosses, tick marks/labels position, number format, date axis <!-- req:slide-0508 -->
- [ ] Series formatting: fill, border, gap width, overlap, explosion (pie), doughnut hole size/angle, marker style/size/fill, line smoothing, shadow/glow/3-D <!-- req:slide-0509 -->
- [ ] Trendlines: linear, exponential, logarithmic, polynomial, power, moving average; forecast forward/backward, equation/R² display <!-- req:slide-0510 -->
- [ ] Error bars: fixed, percentage, standard deviation, standard error, custom +/- values, direction/end style <!-- req:slide-0511 -->
- [ ] Up/down bars, high-low lines (stock), series lines, drop lines <!-- req:slide-0512 -->
- [ ] Chart area / plot area formatting: fill, border, effects, rounded corners <!-- req:slide-0513 -->
- [ ] Legend position, overlay, font; title formatting and linked title from cell <!-- req:slide-0514 -->
- [ ] 3-D chart rotation, perspective, depth, gap depth (3-D types) <!-- req:slide-0515 -->
- [ ] Map chart: geography detection, projection, area labels, colour scale <!-- req:slide-0516 -->
- [ ] Waterfall subtotals/totals, funnel, treemap/sunburst hierarchy labels, histogram bins, box & whisker quartiles/outliers <!-- req:slide-0517 -->
- [ ] Save chart as template (`.crtx`), apply template <!-- req:slide-0518 -->
- [ ] Copy chart between presentations (embed workbook vs link), paste as picture <!-- req:slide-0519 -->
- [ ] Chart animation (see §7.2); chart alt text <!-- req:slide-0520 -->
- [ ] Number formats, date formats, currency in labels/axes preserved <!-- req:slide-0521 -->
- [ ] Chart round-trip: data, cached values, formatting (see §23) <!-- req:slide-0522 -->

## 16. SmartArt <!-- req:slide-0523 -->

- [ ] Insert SmartArt gallery: all layouts — List, Process, Cycle, Hierarchy, Relationship, Matrix, Pyramid, Picture (full PowerPoint catalogue) <!-- req:slide-0524 -->
- [ ] Text pane: edit nodes, promote/demote (Tab/Shift+Tab), add node, delete node, reorder <!-- req:slide-0525 -->
- [ ] Add Shape: before/after/above/below, add assistant (org chart), add bullet <!-- req:slide-0526 -->
- [ ] Layout switching preserving text/structure where possible <!-- req:slide-0527 -->
- [ ] SmartArt Styles gallery (flat, bevel, cartoon, polished, intense, etc.) <!-- req:slide-0528 -->
- [ ] Change Colours gallery (accent/colourful variants) <!-- req:slide-0529 -->
- [ ] Reset Graphic (style, size, position) <!-- req:slide-0530 -->
- [ ] Convert SmartArt to shapes; convert to text <!-- req:slide-0531 -->
- [ ] Node formatting: fill, outline, effects, text formatting per node <!-- req:slide-0532 -->
- [ ] Picture placeholders in picture layouts; replace picture <!-- req:slide-0533 -->
- [ ] Org chart specifics: hanging layout, assistant, both/left/right layout options <!-- req:slide-0534 -->
- [ ] Right-to-left SmartArt direction <!-- req:slide-0535 -->
- [ ] SmartArt size/position, alt text <!-- req:slide-0536 -->
- [ ] SmartArt animation (see §7.2) <!-- req:slide-0537 -->
- [ ] SmartArt round-trip: diagram data, layout, style, colours (see §23) <!-- req:slide-0538 -->

## 17. 3D Models & Morph <!-- req:slide-0539 -->

- [ ] Insert 3D model from device (`.glb`, `.gltf`, `.fbx`, `.obj`, `.stl`, `.ply`, `.3mf`) <!-- req:slide-0540 -->
- [ ] Insert 3D model from online/stock library (animated models where available) <!-- req:slide-0541 -->
- [ ] 3D model views gallery (preset camera angles), turntable / pan & zoom controls on canvas <!-- req:slide-0542 -->
- [ ] 3D model formatting: exact rotation X/Y/Z, pan, zoom (field of view), size/position <!-- req:slide-0543 -->
- [ ] 3D animation scenes for animated models (play, scene picker, timing in show) <!-- req:slide-0544 -->
- [ ] Morph transition: object move/resize/rotate/colour/opacity interpolation between duplicate slides <!-- req:slide-0545 -->
- [ ] Morph: text morph (by word / by character), morph effect options <!-- req:slide-0546 -->
- [ ] Morph: forced object matching with `!!` naming, Morph with 3D model rotation/zoom <!-- req:slide-0547 -->
- [ ] Morph: chart/SmartArt/table morph behaviour, image crop morph <!-- req:slide-0548 -->
- [ ] Morph duration/easing; Morph + advance timing; Morph in video export <!-- req:slide-0549 -->
- [ ] Morph round-trip: transition type + options preserved (see §23) <!-- req:slide-0550 -->

## 18. Accessibility <!-- req:slide-0551 -->

- [ ] Accessibility Checker: missing alt text, reading order, colour contrast, table header, merged/split cells, slide title missing/duplicate, link text, captions, etc. (full rule set) <!-- req:slide-0552 -->
- [ ] Alt text: title + description per object, auto-generated alt text (AI) with review, mark as decorative <!-- req:slide-0553 -->
- [ ] Reading Order pane: reorder objects, set reading sequence, screen-reader order = pane order <!-- req:slide-0554 -->
- [ ] Slide titles unique; title placeholder vs text box title detection <!-- req:slide-0555 -->
- [ ] Colour contrast checker for text/background pairs <!-- req:slide-0556 -->
- [ ] Captions/subtitles for audio/video; live subtitles in show (see §8) <!-- req:slide-0557 -->
- [ ] Audio description / narration track handling <!-- req:slide-0558 -->
- [ ] Keyboard accessibility of entire editor (ribbon, panes, canvas, dialogs) <!-- req:slide-0559 -->
- [ ] Screen reader support: object names, roles, slide announcements, comment announcements <!-- req:slide-0560 -->
- [ ] High-contrast / forced-colours mode; reduced motion respect <!-- req:slide-0561 -->
- [ ] Accessible PDF export tagging (reading order, alt text, headings, table headers) <!-- req:slide-0562 -->
- [ ] Check accessibility before export/share prompt (optional setting) <!-- req:slide-0563 -->

## 19. Printing & Handouts <!-- req:slide-0564 -->

- [ ] Print backstage: printer picker, copies, collation, printer properties <!-- req:slide-0565 -->
- [ ] Print range: all slides, selection, current slide, custom range, sections — Remaining: sections and print backstage UI remain. Implemented part: implemented subset: print engine `plugins/slide/functions/slide-print.ts` (all/current/selection/custom resolution, custom range parse with named errors, hidden-slide option, unit-tested <!-- req:slide-0566 -->
- [ ] Print layout: full-page slides <!-- req:slide-0567 -->
- [ ] Print handouts: 1, 2, 3 (with lines), 4, 6, 9 slides per page, horizontal/vertical order — Remaining: rendering and preview remain. Implemented part: implemented subset: handout layout engine in `plugins/slide/functions/slide-print.ts` (grids 1/2/3/4/6/9, note lines on 3, horizontal/vertical fill, collated/uncollated copy order, unit-tested <!-- req:slide-0568 -->
- [ ] Print notes pages, outline view printing <!-- req:slide-0569 -->
- [ ] Frame slides, scale to fit paper, high-quality print, print hidden slides, print comments/ink markups — Remaining: high-quality/comments rendering remain. Implemented part: implemented subset: frame + scale-to-fit placement engine in `plugins/slide/functions/slide-print.ts` (`fitSlideToPage`: centred in printable area, aspect-preserving, overflow named, frame rect hugs placed slide, unit-tested <!-- req:slide-0570 -->
- [ ] Colour / grayscale / pure black-and-white printing <!-- req:slide-0571 -->
- [ ] Header/footer on handouts/notes (date, page number, header, footer) <!-- req:slide-0572 -->
- [ ] Page setup: paper size, orientation, margins for handouts/notes — Remaining: handout/notes surfaces consuming it remain. Implemented part: implemented subset: page-setup engine in `plugins/slide/functions/slide-print.ts` (`printPageSetup`: letter/legal/tabloid/A3/A4/A5, portrait/landscape, margins with named errors, printable area, unit-tested <!-- req:slide-0573 -->
- [ ] Handout Master / Notes Master affect print layout (see §12) <!-- req:slide-0574 -->
- [ ] Print preview with page navigation, zoom <!-- req:slide-0575 -->
- [ ] Export handouts to Word (notes next to / below slides, blank lines, outline only, paste vs link) <!-- req:slide-0576 -->
- [ ] PDF export print settings parity (see §23) <!-- req:slide-0577 -->

## 20. Keyboard Shortcuts <!-- req:slide-0578 -->

- [ ] General: Ctrl+N/O/S/P, Ctrl+W close, Ctrl+Z/Y undo/redo, F1 help, Ctrl+F1 ribbon, Alt ribbon keytips (full keytip sequences) <!-- req:slide-0579 -->
- [ ] Clipboard/text: Ctrl+X/C/V, Ctrl+Alt+V paste special, Ctrl+B/I/U, Ctrl+L/E/R/J, Ctrl+]/[ font size, Shift+F3 case, Ctrl+Space clear character formatting, Ctrl+K hyperlink <!-- req:slide-0580 -->
- [ ] Slides: Ctrl+M new slide, Ctrl+D duplicate slide/object, Ctrl+Shift+D duplicate slide, PageUp/Down prev/next, Home/End first/last, Ctrl+Shift+arrow move slide/section <!-- req:slide-0581 -->
- [ ] Objects: arrow nudge, Ctrl+arrow fine nudge, Shift+arrow resize, Tab/Shift+Tab cycle objects, Enter/F2 edit text, Esc select parent/exit, Ctrl+A select all, Ctrl+G group, Ctrl+Shift+G ungroup, Alt+F10 selection pane <!-- req:slide-0582 -->
- [ ] Text editing: Ctrl+arrow word jump, Ctrl+Shift+arrow word select, Ctrl+Home/End, Ctrl+Backspace/Delete word delete, Ctrl+Shift+>/< font size, Alt+Shift+arrow promote/demote/move paragraph <!-- req:slide-0583 -->
- [ ] Find/replace Ctrl+F/H, spelling F7, thesaurus Shift+F7, macros Alt+F8, VBA editor Alt+F11 (see §21) <!-- req:slide-0584 -->
- [ ] Views: Alt+W then view keys, Ctrl+Shift+normal/sorter/notes shortcuts where PowerPoint defines them, zoom shortcuts <!-- req:slide-0585 -->
- [ ] Slideshow: F5, Shift+F5, Esc, B/W black/white, S pause, P pen, Ctrl+P pen, Ctrl+A arrow, Ctrl+E eraser, Ctrl+H hide pointer, Ctrl+L laser, number+Enter jump, Alt+Tab / presenter shortcuts (see §8) <!-- req:slide-0586 -->
- [ ] Rebindable keybindings via Dockflow keybinding registry, conflict detection, reset to PowerPoint defaults <!-- req:slide-0587 -->
- [ ] Shortcut help / cheat sheet surface listing all bindings <!-- req:slide-0588 -->
- [ ] Mac equivalents (Cmd instead of Ctrl) where Dockflow runs on Mac <!-- req:slide-0589 -->

## 21. Macros / VBA Status <!-- req:slide-0590 -->

- [ ] Macro security model documented: macros never auto-run on open <!-- req:slide-0591 -->
- [ ] `.pptm` open: preserve macro project (VBA binary) untouched on round-trip, or explicit documented loss warning <!-- req:slide-0592 -->
- [ ] Macros dialog (Alt+F8): list macros in presentation — or documented not-supported state <!-- req:slide-0593 -->
- [ ] VBA editor (Alt+F11) — or documented not-supported state with reason <!-- req:slide-0594 -->
- [ ] Run macro / step / edit / create / delete — or documented not-supported state <!-- req:slide-0595 -->
- [ ] Action settings "run macro" preserved in file even if not executable <!-- req:slide-0596 -->
- [ ] Add-ins: Office web add-ins (task pane / content add-ins) — or documented status <!-- req:slide-0597 -->
- [ ] COM/VSTO add-ins — documented not-supported (server/web architecture) <!-- req:slide-0598 -->
- [ ] Trust Center macro settings UI reflecting actual behaviour (disable all / disable with notification / enable) <!-- req:slide-0599 -->
- [ ] Signed macro project signature preserved / invalidated honestly on edit <!-- req:slide-0600 -->
- [ ] Automation API equivalent: Dockflow server API / scripting for presentations documented <!-- req:slide-0601 -->

## 22. Collaboration, Co-authoring & Comments <!-- req:slide-0602 -->

- [ ] Real-time co-authoring: multiple editors, live cursors/selections, presence avatars <!-- req:slide-0603 -->
- [ ] Presence: who is viewing/editing which slide, follow presenter / follow user <!-- req:slide-0604 -->
- [ ] Operational transform / CRDT merge of concurrent edits (text, shapes, slides, order) without data loss <!-- req:slide-0605 -->
- [ ] Conflict handling: same-object edits, slide delete vs edit, offline edits merging on reconnect <!-- req:slide-0606 -->
- [ ] AutoSave to server with version history (see §1), restore previous version, named versions <!-- req:slide-0607 -->
- [ ] Comments: threaded comments on slide/object/text, @mentions with notifications <!-- req:slide-0608 -->
- [ ] Comments: reply, edit, delete, resolve/reopen, filter (all/open/resolved/mine) <!-- req:slide-0609 -->
- [ ] Comments pane: navigate to commented slide/object, comment pins on canvas <!-- req:slide-0610 -->
- [ ] Modern comments vs legacy comments round-trip in `.pptx` <!-- req:slide-0611 -->
- [ ] Sharing permissions: view / comment / edit, link sharing scope, expiry, password-protected link <!-- req:slide-0612 -->
- [ ] Guest / anonymous view link behaviour; request-access flow <!-- req:slide-0613 -->
- [ ] Change notifications (email/in-app) for comments, mentions, edits <!-- req:slide-0614 -->
- [ ] Block authors / object locking during co-authoring, lock expiry <!-- req:slide-0615 -->
- [ ] Compare/merge for non-real-time collaboration (see §10) <!-- req:slide-0616 -->
- [ ] Activity feed: who changed what, when (per slide) <!-- req:slide-0617 -->
- [ ] Present live to collaborators (see §8); audience can view current slide remotely <!-- req:slide-0618 -->
- [ ] Chat / meeting integration entry points — or documented omission <!-- req:slide-0619 -->

## 23. File Formats & Round-Trip Fidelity <!-- req:slide-0620 -->

### 23.1 Formats <!-- req:slide-0621 -->

- [ ] `.pptx` open/save (OOXML PresentationML, ECMA-376 / ISO 29500 strict + transitional) <!-- req:slide-0622 -->
- [ ] `.pptm` macro-enabled open/save (macro preservation, see §21) <!-- req:slide-0623 -->
- [ ] `.potx` / `.potm` template open/save; new presentation from template <!-- req:slide-0624 -->
- [ ] `.ppsx` / `.ppsm` slideshow open (opens in show) / save <!-- req:slide-0625 -->
- [ ] `.ppt` legacy binary (97–2003) open; save-as `.ppt` — or documented read-only status <!-- req:slide-0626 -->
- [ ] `.odp` OpenDocument Presentation open/save <!-- req:slide-0627 -->
- [ ] `.thmx` theme open/save/apply <!-- req:slide-0628 -->
- [ ] PDF export (slides / handouts / notes / outline, tagged accessible PDF, PDF/A option) <!-- req:slide-0629 -->
- [ ] XPS export — or documented omission <!-- req:slide-0630 -->
- [ ] Image export: PNG, JPEG, GIF, BMP, TIFF, SVG, EMF/WMF — per slide / all slides, resolution/DPI setting <!-- req:slide-0631 -->
- [ ] Video export: MP4, WMV (quality, timings/narrations, see §9) <!-- req:slide-0632 -->
- [ ] Rich Text / outline export (`.rtf`), plain text outline import/export <!-- req:slide-0633 -->
- [ ] HTML export — or documented omission <!-- req:slide-0634 -->
- [ ] Import: Word outline (`.docx`) → slides; text outline → slides <!-- req:slide-0635 -->
- [ ] Import: PDF → slides (editable reconstruction vs image-per-slide, documented fidelity) <!-- req:slide-0636 -->
- [ ] Import: images → photo album / slides; Keynote `.key` — or documented status <!-- req:slide-0637 -->
- [ ] Embedded fonts on save (subset / full), font embedding licence respect <!-- req:slide-0638 -->
- [ ] Compress media / compress pictures on save (quality levels, delete cropped areas) <!-- req:slide-0639 -->
- [ ] File size optimisation: remove unused masters/layouts/media on save (opt-in) <!-- req:slide-0640 -->

### 23.2 Round-trip fidelity (open in Slide → save → reopen in PowerPoint, and vice versa) <!-- req:slide-0641 -->

- [ ] Slides, sections, slide order, hidden slides, custom shows preserved <!-- req:slide-0642 -->
- [ ] Masters, layouts, themes (colours/fonts/effects/backgrounds) preserved, incl. multiple masters <!-- req:slide-0643 -->
- [ ] Placeholders, prompt text, layout inheritance preserved <!-- req:slide-0644 -->
- [ ] Text: runs, fonts, sizes, colour, effects, spacing, bullets/numbering levels, autofit preserved <!-- req:slide-0645 -->
- [ ] Shapes: preset geometry + adjustment values, freeform paths, connectors + glue preserved <!-- req:slide-0646 -->
- [ ] Fills/outlines/effects (gradient stops, picture fills, shadow/glow/bevel/3-D) preserved <!-- req:slide-0647 -->
- [ ] Pictures: crop, corrections, recolour, artistic effects, SVG/EMF vectors preserved <!-- req:slide-0648 -->
- [ ] Tables: style, banding options, merges, borders, shading, cell margins preserved (slice 2: cells/header/banding round-trip in slide-smoke) <!-- req:slide-0649 -->
- [ ] Charts: chart type, data workbook, cached values, series/axis formatting preserved (slice 2: type/categories/values round-trip in slide-smoke) <!-- req:slide-0650 -->
- [ ] SmartArt: diagram data, layout, style, colour variant preserved (not flattened to shapes) <!-- req:slide-0651 -->
- [ ] Animations: effects, timing, triggers, text/chart/SmartArt grouping preserved (slice 2: entrance effect/start/duration round-trip in slide-smoke) <!-- req:slide-0652 -->
- [ ] Transitions: type, effect options, duration, sound, advance settings preserved (slice 2: type/duration/advance round-trip in slide-smoke) <!-- req:slide-0653 -->
- [ ] Morph: transition + `!!` forced-matching names preserved <!-- req:slide-0654 -->
- [ ] Media: embedded audio/video bytes, trim, poster frame, playback options, captions preserved <!-- req:slide-0655 -->
- [ ] 3D models: model bytes, camera view, animation scene preserved <!-- req:slide-0656 -->
- [ ] Ink strokes, comments (modern + legacy), notes, handout/notes masters preserved <!-- req:slide-0657 -->
- [ ] Hyperlinks, action settings, Zoom links (slide/section/summary) preserved (slice 2: web hyperlink round-trip in slide-smoke) <!-- req:slide-0658 -->
- [ ] Headers/footers, slide numbers, date/time fields preserved <!-- req:slide-0659 -->
- [ ] Document properties, custom properties, custom XML parts preserved <!-- req:slide-0660 -->
- [ ] Unknown / future OOXML parts preserved verbatim (no silent stripping) <!-- req:slide-0661 -->
- [ ] Password-encrypted files: open with password, save encrypted <!-- req:slide-0662 -->
- [ ] Digital signatures: verify on open, invalidate honestly on edit <!-- req:slide-0663 -->
- [ ] Fidelity test corpus: real PowerPoint files covering every section above, automated diff/regression <!-- req:slide-0664 -->

## 24. Core Editor & Canvas <!-- req:slide-0665 -->

- [ ] Slide canvas: click select, drag move, resize handles (8), rotate handle, marquee select, lasso select <!-- req:slide-0666 -->
- [ ] Smart guides: alignment/distribution snapping with visual guides and spacing labels <!-- req:slide-0667 -->
- [ ] Snap to grid/guides/shapes toggles and thresholds (see §11.3) <!-- req:slide-0668 -->
- [ ] Inline text editing on canvas (caret, selection, IME composition, spellcheck squiggles) <!-- req:slide-0669 -->
- [ ] Mini toolbar on selection (font, size, colour, bold/italic, bullets, alignment) <!-- req:slide-0670 -->
- [ ] Context menus: slide, shape, text, picture, table, chart, thumbnail, section — PowerPoint menu contents <!-- req:slide-0671 -->
- [ ] Contextual ribbon tabs: Shape Format, Picture Format, Table Design/Layout, Chart Design/Format, SmartArt Design/Format, Video/Audio Format/Playback, 3D Model Format, Ink tools <!-- req:slide-0672 -->
- [ ] Format pane per object type (fill/line/effects/size/properties/alt text) <!-- req:slide-0673 -->
- [ ] Thumbnail pane rendering (server-rendered thumbnails, live update, hidden-slide styling, section headers) <!-- req:slide-0674 -->
- [ ] Notes pane editing with formatting, spellcheck, comment anchoring (slice 1-2: notes pane + pptx notes round-trip) <!-- req:slide-0675 -->
- [ ] Zoom canvas (Ctrl+wheel, pinch), pan (space-drag / middle-drag / scrollbars), fit-to-window <!-- req:slide-0676 -->
- [ ] Drag files/images/text from OS/other apps onto canvas and thumbnail pane <!-- req:slide-0677 -->
- [ ] Copy/paste between Slide, Sheet, Document panels with format fidelity <!-- req:slide-0678 -->
- [ ] Undo/redo across all operations incl. slide ops, animation edits, master edits (see §2.6) <!-- req:slide-0679 -->
- [ ] Autosave indicator, dirty state, save-on-close prompt (see §1) <!-- req:slide-0680 -->
- [ ] Performance: large decks (500+ slides, heavy media) scroll/edit without jank; virtualised thumbnails <!-- req:slide-0681 -->
- [ ] Localisation: UI in EN/CS/SK (Dockflow i18n), proofing dictionaries per language, RTL UI mirroring <!-- req:slide-0682 -->
- [ ] Help: searchable help, tell-me / search box for commands (Alt+Q), command palette integration with Dockflow omnibar <!-- req:slide-0683 -->
