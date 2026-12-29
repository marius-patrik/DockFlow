# Document Layout tab (§6) — plan & contract

Status: landed slice (2026-12-27) — §6 Page Setup/Columns/Breaks/Line Numbers/Hyphenation/Paragraph numeric; Arrange is next. Parity: `.agents/notes/requirements/document.md` §6.

## Scope of this slice

Page Setup depth + Columns + Breaks + Line Numbers + Hyphenation +
Layout-tab paragraph numeric controls. Arrange (object position/wrap/
align/group) is the next §6 slice — it needs the shared object engine.

Already landed before this slice: margin presets (6), paper presets (7),
per-side margins in the model, page-break-before.

## Contract

`PageSetup` (`packages/client/src/lib/document-types.ts`, shared client/server) gains
optional layout fields, all absent = Word defaults, so old saves and
the wire shape stay valid:

- `orientation: 'portrait' | 'landscape'`
- `customPaperCm: { widthCm, heightCm } | null` (overrides `paper`)
- `gutterCm: number`, `gutterPosition: 'left' | 'top'`
- `columns: { count, spacingCm, equalWidth, widthsCm, lineBetween }`
- `lineNumbers: { mode: 'none'|'continuous'|'restart-page'|'restart-section',
  startAt, countBy, distanceCm }`
- `hyphenation: { mode: 'none'|'automatic'|'manual', zoneCm,
  limitConsecutive, hyphenateCaps }`
- `verticalAlign: 'top' | 'center' | 'justified' | 'bottom'`
- `headerDistanceCm`, `footerDistanceCm`

Engine `packages/client/src/lib/document/layout.ts` (pure, unit-tested):
normalisation with clamps, column presets (one/two/three/left/right),
resolved page dimensions (orientation + custom), effective margins
(gutter folded in), column widths, Typst clause generation, catalogue
for the server/MCP surface.

Rendering: editor page width/padding/columns/hyphenation follow the
resolved layout; Typst export emits `flipped`/custom `width`+`height`,
per-side margins incl. gutter, `columns:` + `#set columns(gutter:)`,
`#set par.line(numbering:)` and `#set text(hyphenate:)`.
Column break = `columnBreakBefore` paragraph attr (CSS
`break-before: column`, Typst `#colbreak()`, round-trips).
Suppress-line-numbers paragraph attr already exists; the Layout bar
toggles it. Manual hyphenation review lists long words with suggested
break points (engine) and inserts soft hyphens on accept.

Server: `document.layout.catalogue` + `document.layout.resolve`
(auto-MCP), protected, no host access needed (pure computation).

UI: Layout bar in the editor (toolbar Layout submenu), Page Setup
dialog with Margins / Paper / Layout tabs, numeric indent + spacing
controls applying to the selection. EN/CS/SK strings.

## Honest partials

- One section per document (existing model): apply-to section/point-
  forward and per-section orientation/columns/line-number restart
  resolve as whole-document until §12 sections land; the dialog says so.
- Line-between columns and hyphenation zone/limit/caps are stored and
  shown; Typst has no direct equivalent, editor draws the rule.
- Vertical alignment applies on Typst export (`page` content alignment
  via `align`) only when not top; editor is a continuous page surface.
