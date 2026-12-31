# Document requirements — Layout > Arrange (§6) <!-- req:document-arrange-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-arrange-0002 -->
parity state and open clauses live in [document.md](document.md)
(§6 Layout > Arrange). No profile special cases.

## Scope <!-- req:document-arrange-0003 -->

The shared object engine behind Word's Layout > Arrange group, applied <!-- req:document-arrange-0004 -->
uniformly to every floating/inline object kind in the document:
picture (`image`), shape/icon (`documentShape`), drawing
(`documentDrawing`), chart (`documentChart`), SmartArt
(`documentSmartArt`), table (`table`) and text box (shape with text).
One model, one renderer, one bar — no per-kind arrange code.

- Position presets (9-point grid, with text wrapping) + More Layout <!-- req:document-arrange-0005 -->
  Options: horizontal/vertical alignment or absolute offset relative
  to margin / page / column / character / paragraph / line.
- Wrap Text: in line, square, tight, through, top and bottom, behind <!-- req:document-arrange-0006 -->
  text, in front of text; wrap side (both / left / right / largest);
  wrap points (normalised polygon, editable + reset); distance from
  text per side.
- Bring forward / to front, send backward / to back; Selection pane <!-- req:document-arrange-0007 -->
  listing every object with z-order, visibility, rename, reorder.
- Align (left/centre/right/top/middle/bottom) to page / margin / <!-- req:document-arrange-0008 -->
  selected objects; distribute horizontally / vertically.
- Group / ungroup / regroup (group id + shared move/align semantics). <!-- req:document-arrange-0009 -->
- Rotate presets (90° steps), flip horizontal/vertical, free angle. <!-- req:document-arrange-0010 -->
- Size: width/height numeric, lock aspect, relative size (% of page / <!-- req:document-arrange-0011 -->
  margin).
- Anchor: move with text, lock anchor, anchor paragraph recorded. <!-- req:document-arrange-0012 -->
- Layout Options floating button on object selection (opens the <!-- req:document-arrange-0013 -->
  Arrange section of the Layout bar).

## Contract <!-- req:document-arrange-0014 -->

`ObjectArrange` (`packages/client/src/lib/document/arrange.ts`, pure, junk-repair <!-- req:document-arrange-0015 -->
normalisation) is stored as the `arrange` attribute on each object
node (absent = stock inline flow, old saves valid). Fields: `name`,
`wrap`, `wrapSide`, `wrapPoints`, `distanceCm {top,bottom,left,right}`,
`horizontal {relativeTo, align, offsetCm}`, `vertical {…}`, `zOrder`,
`hidden`, `groupId`, `rotation`, `flipH`, `flipV`, `widthCm`,
`heightCm`, `lockAspect`, `relativeWidth {percent, relativeTo} | null`,
`relativeHeight`, `moveWithText`, `lockAnchor`, `anchorParagraph`.

Engine (pure, unit-tested): normalisation, position presets, <!-- req:document-arrange-0016 -->
`arrangeCssStyle` (editor + HTML export agree: float for square/tight/
through with wrap side, clear for top-and-bottom, absolute offsets
for behind/front, shape-outside polygon for tight/through wrap
points, z-index, rotation/flips, distance margins, hidden),
`arrangeTypst` (place/float/box clauses for export), align/distribute
geometry over object rects, z-order moves, group/ungroup/regroup over
an object list, catalogue for the server surface.

Object inventory: `collectDocumentObjects(docJson)` walks the <!-- req:document-arrange-0017 -->
Tiptap JSON, returning every arrangeable node with kind, name,
position in document order and normalised arrange state — the
Selection pane and align/distribute/group operate on this list, and
the bar writes back through node attribute updates at recorded
positions. Multi-select in the Selection pane drives align /
distribute / group; the editor selection drives single-object ops.

Server: `document.arrange.catalogue`, `document.arrange.resolve` <!-- req:document-arrange-0018 -->
(normalise + CSS + Typst for one arrange state) and
`document.arrange.objects` (inventory + align/distribute/group/
z-order over a supplied object list) — auto-MCP, protected, pure
computation, no host access.

UI: Arrange tab in the Layout bar (toolbar Layout submenu gains <!-- req:document-arrange-0019 -->
Arrange; the floating Layout Options button on a selected object
opens it). EN/CS/SK strings.

## Honest partials <!-- req:document-arrange-0020 -->

- The editor is a continuous page surface: behind/in-front objects <!-- req:document-arrange-0021 -->
  render absolutely offset from their anchor paragraph; exact
  page-relative placement resolves on Typst/PDF export.
- Tight/through wrap uses CSS `shape-outside` polygon in the editor; <!-- req:document-arrange-0022 -->
  Typst export approximates with a float box (no contour wrap).
- Grouping is a shared group id with joint align/move semantics in <!-- req:document-arrange-0023 -->
  the Selection pane; grouped objects keep individual anchors (Word
  group anchors land with §12 sections).
- Table arrange applies wrap/align/z-order; column geometry stays <!-- req:document-arrange-0024 -->
  with the Table bar.
