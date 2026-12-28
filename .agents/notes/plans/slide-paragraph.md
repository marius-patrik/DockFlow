# Slide slice 7 — Paragraph (§2.4)

Status: built (2026-12-27), merge-pending stacked on slice 6. Parity 66 checked / 530 open. Picture bullet + custom number format render on canvas; PPTX carries bullet char/colour/size and numbering style/start.

## Scope

PowerPoint Home §2.4 Paragraph, shape-level paragraph formatting (the
model is one paragraph format per shape; each text line is a paragraph
with its own list level):

- Bullets: on/off, bullet gallery, custom character, picture bullet
  (uploaded image), colour, size %, indent.
- Numbering: on/off, styles (1. 1) (1) a. A. i. I. …), start at,
  custom format with `%1` placeholder.
- Multilevel lists: per-line level 0–8, promote/demote buttons,
  Tab / Shift+Tab while editing, Alt+Shift+arrows.
- Line spacing: single / 1.5 / double / multiple / exact pt / at-least
  pt; space before/after pt.
- Alignment left/centre/right/justify/distributed (Ctrl+L/E/R/J).
- Text direction: horizontal, rotate 90°/270°, stacked.
- Columns in text box: count + spacing.
- Paragraph dialog: indents (left/right/first-line), spacing, tabs,
  line/page-break flags, RTL, AutoFit, wrap, internal margins.
- Ruler: inch ticks over the selected shape, indent markers, tab stops
  (left/centre/right/decimal + leader) add/remove.
- AutoFit: do not autofit / shrink text on overflow / resize shape.
- Word wrap, internal margins, anchor (existing valign).
- Right-to-left paragraph direction.

Convert to SmartArt (the §2.4 remaining item) is built: layout picker
by category with a structure-based suggestion, grouping
grouped (sub-levels inside their node, PowerPoint default) / flat
(every paragraph a node) / topOnly, adjustable node cap (1–12, the
node-geometry render limit; overflow merges into the last node),
in-place conversion keeping box/id/source text, and convert back to
text restoring paragraphs + levels. Full SmartArt catalogue/styles
stay §16.

## Contract

Model additions on `slideShapeSchema` (all defaulted, old decks parse):
`align` gains `distributed`; `listType` none|bullet|number,
`bulletChar`, `bulletColor` (empty = text colour), `bulletSizePct`,
`bulletIndentIn`, `bulletImageDataUrl` (optional), `numberStyle`,
`numberStart`, `numberFormat`, `listLevels` (per-line 0–8),
`spaceBeforePt`, `spaceAfterPt`, `lineSpacingMode`
multiple|exact|atLeast, `lineSpacingPt`, `textDirection`
horizontal|rotate90|rotate270|stacked, `columns`, `columnSpacingIn`,
`indentLeftIn`, `indentRightIn`, `indentFirstLineIn`, `tabStops`
({posIn, align, leader}[]), `autoFit` none|shrink|resize, `wordWrap`,
`marginLeftIn/Right/Top/Bottom`, `rtl`, `keepLinesTogether`,
`keepWithNext`, `widowControl`.

`src/lib/slide-paragraph.ts` (pure, shared client/server): bullet
gallery + numbering styles, `formatListNumber`, `paragraphLines(shape)`
(lines with level + computed marker; numbering counters per level),
`promoteLines`/`demoteLines`, `toggleListType`, `paragraphCss(shape)`,
`lineSpacingCss`, `autoFitScale(shape)` estimate, `rulerTicks(widthIn)`,
`expandTabStops(text, stops, charWidthIn)`.

Server (auto-MCP): `presentations.paragraphCatalogue`,
`presentations.applyParagraphFormat` (deck + ids + patch),
`presentations.listMarkers` (computed markers for a shape),
`presentations.setListLevel` (promote/demote lines server-side).

PPTX: export via pptxgenjs text runs per paragraph (`bullet` options:
character/number type, indent, colour; `breakLine`), alignment incl.
distributed→justify, line spacing multiple/exact, space before/after,
internal margins, columns + text direction + RTL + AutoFit via XML
injection into `a:bodyPr` (`numCol`, `vert`, `rtl`, `normAutofit` /
`spAutoFit` / `noAutofit`, `wrap`), tab stops + indents injected into
`a:pPr`. Import parses `a:buChar`/`a:buAutoNum`/`a:buNone`, `lvl=`,
`algn=dist`, `lnSpc` pct/pts, `spcBef`/`spcAft`, `marL`/`indent`,
`a:tabLst`, bodyPr `numCol`/`vert`/`rtl`/autofit/wrap/margins.

## Verification

Unit tests `tests/unit/slide-paragraph.test.ts`; slide-smoke slice-7
checks incl. PPTX round-trip of bullets/numbering/levels/spacing/
columns/direction; i18n EN/CS/SK keys; Biome; bun-build panel +
server. No new dependencies, no profile special cases.

## Convert to SmartArt contract

Model: `smartArtItemLevels` (per-item level 0–8, parallel to
`smartArtItems`, defaulted); `smartArtItems` entries widened to 2,000
chars so a node can carry grouped sub-level lines (indented two
spaces per level). Lib (`slide-paragraph.ts`): `canConvertToSmartArt`,
`suggestSmartArtLayout`, `smartArtConversionPreview(shape, options)`
(layoutId/grouping/maxItems → items, levels, sourceLines,
overflowMerged, skippedLines), `convertParagraphsToSmartArt`,
`convertSmartArtToParagraphs`. Typed list markers matching the active
list type are stripped; tab-outline levels are inferred when no list
levels are stored; levels normalise to the shallowest paragraph.
Server (auto-MCP): `presentations.convertToSmartArt` (deck + ids +
layoutId/grouping/maxItems/previewOnly → preview + deck),
`presentations.convertFromSmartArt`; `paragraphCatalogue` lists the
groupings. Panel: Paragraph section Convert block (layout select by
category, grouping, max nodes, live preview counts, convert /
convert-back; icons on the shared `--icon-size-sm` token). Canvas
SmartArt nodes render grouped lines `pre-line`; PPTX export already
writes node text multiline. i18n EN/CS/SK `slide.convertToSmartArt`
etc. Verified: `tests/unit/slide-paragraph.test.ts` Convert suite.
