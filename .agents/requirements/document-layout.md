# Document requirements — Layout tab (§6) <!-- req:document-layout-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-layout-0002 -->
parity state and open clauses live in [document.md](document.md)
(§6 Layout). No profile special cases.

## Scope <!-- req:document-layout-0003 -->

Page Setup depth + Columns + Breaks + Line Numbers + Hyphenation + <!-- req:document-layout-0004 -->
Layout-tab paragraph numeric controls, margin presets (6), paper
presets (7), per-side margins in the model and page-break-before.
Arrange (object position/wrap/align/group) is the shared object
engine in [document-arrange.md](document-arrange.md).

## Contract <!-- req:document-layout-0005 -->

`PageSetup` (`packages/client/src/lib/document-types.ts`, shared client/server) carries <!-- req:document-layout-0006 -->
optional layout fields, all absent = Word defaults, so old saves and
the wire shape stay valid:

- `orientation: 'portrait' | 'landscape'` <!-- req:document-layout-0007 -->
- `customPaperCm: { widthCm, heightCm } | null` (overrides `paper`) <!-- req:document-layout-0008 -->
- `gutterCm: number`, `gutterPosition: 'left' | 'top'` <!-- req:document-layout-0009 -->
- `columns: { count, spacingCm, equalWidth, widthsCm, lineBetween }` <!-- req:document-layout-0010 -->
- `lineNumbers: { mode: 'none'|'continuous'|'restart-page'|'restart-section', <!-- req:document-layout-0011 -->
  startAt, countBy, distanceCm }`
- `hyphenation: { mode: 'none'|'automatic'|'manual', zoneCm, <!-- req:document-layout-0012 -->
  limitConsecutive, hyphenateCaps }`
- `verticalAlign: 'top' | 'center' | 'justified' | 'bottom'` <!-- req:document-layout-0013 -->
- `headerDistanceCm`, `footerDistanceCm` <!-- req:document-layout-0014 -->

Engine `packages/client/src/lib/document/layout.ts` (pure, unit-tested): <!-- req:document-layout-0015 -->
normalisation with clamps, column presets (one/two/three/left/right),
resolved page dimensions (orientation + custom), effective margins
(gutter folded in), column widths, Typst clause generation, catalogue
for the server/MCP surface.

Rendering: editor page width/padding/columns/hyphenation follow the <!-- req:document-layout-0016 -->
resolved layout; Typst export emits `flipped`/custom `width`+`height`,
per-side margins incl. gutter, `columns:` + `#set columns(gutter:)`,
`#set par.line(numbering:)` and `#set text(hyphenate:)`.
Column break = `columnBreakBefore` paragraph attr (CSS
`break-before: column`, Typst `#colbreak()`, round-trips).
Suppress-line-numbers paragraph attr already exists; the Layout bar
toggles it. Manual hyphenation review lists long words with suggested
break points (engine) and inserts soft hyphens on accept.

Server: `document.layout.catalogue` + `document.layout.resolve` <!-- req:document-layout-0017 -->
(auto-MCP), protected, no host access needed (pure computation).

UI: Layout bar in the editor (toolbar Layout submenu), Page Setup <!-- req:document-layout-0018 -->
dialog with Margins / Paper / Layout tabs, numeric indent + spacing
controls applying to the selection. EN/CS/SK strings.

## Honest partials <!-- req:document-layout-0019 -->

- One section per document (existing model): apply-to section/point- <!-- req:document-layout-0020 -->
  forward and per-section orientation/columns/line-number restart
  resolve as whole-document until §12 sections land; the dialog says so.
- Line-between columns and hyphenation zone/limit/caps are stored and <!-- req:document-layout-0021 -->
  shown; Typst has no direct equivalent, editor draws the rule.
- Vertical alignment applies on Typst export (`page` content alignment <!-- req:document-layout-0022 -->
  via `align`) only when not top; editor is a continuous page surface.
