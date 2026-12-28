# Slide slice 8 — Drawing (Home) (§2.5)

Status: built (2026-12-27), merge-pending stacked on slice 7.
Parity 77 checked / 519 open. Picture/texture fills render on
canvas; PPTX carries the solid fallback colour. No new dependencies, no profile special cases.

## Scope

PowerPoint Home §2.5 Drawing:

- Shape gallery by category — lines, rectangles, basic shapes, block
  arrows, equation shapes, flowchart, stars and banners, callouts —
  with search and a recently-used row (persisted locally).
- Arrange: bring forward/to front, send backward/to back (existing),
  selection pane entry, align (left/centre/right/top/middle/bottom,
  relative to slide or selection), distribute horizontally/vertically,
  rotate (90° L/R, flip horizontal/vertical, free rotate handle, exact
  angle), group / ungroup / regroup.
- Quick Styles gallery for shapes (theme-derived presets).
- Shape Fill: theme, standard, custom, picture, gradient, texture,
  no fill.
- Shape Outline: colour, weight, dashes, arrows, no outline.
- Shape Effects: preset, shadow, reflection, glow, soft edges,
  bevel, 3-D rotation.
- Shape Format pane entry: the Drawing section in the inspector is
  that pane (fill/outline/effects/arrange in one place).

Multi-select (Shift-click on canvas, checkboxes in the selection
pane) backs align/distribute/group; clicking a grouped shape selects
the whole group.

## Contract

Model additions on `slideShapeSchema` (all defaulted, old decks
parse): `geometry` (OOXML preset name, empty = derive from `kind`),
`groupId` (empty = ungrouped), `fillType`
solid|none|gradient|picture|texture, `gradientFrom`, `gradientTo`,
`gradientAngle`, `fillImageDataUrl` (optional), `texture`
(none|dots|diagonal|grid|cross|waves), `dash` gains
dashDot|longDash|roundDot, `lineCap` flat|round|square, `lineJoin`
miter|round|bevel, `arrowStart`/`arrowEnd`
none|arrow|stealth|diamond|oval|triangle, `effectPreset` (empty =
none), `shapeShadow`, `shapeReflection`, `shapeGlow`,
`shapeSoftEdges`, `shapeBevel`, `shapeRotation3d` (degrees, x/y via
`shapeRotation3dY`), `quickStyle` (preset id, empty = none).

`src/lib/slide-drawing.ts` (pure, shared client/server):
`SHAPE_GALLERY` (preset, label, category, kind, clip-path),
`searchShapeGallery`, `recentShapes` helpers, `makeGalleryShape`,
`QUICK_STYLES` + `quickStylePatch(style, theme)`,
`TEXTURE_PATTERNS`, `fillCss(shape)`, `shapeEffectCss(shape)`,
`alignShapes(shapes, ids, mode, relativeTo, deck)`,
`distributeShapes(shapes, ids, axis)`, `rotateShapes`,
`groupShapes`/`ungroupShapes`/`regroupShapes` (regroup remembers the
last ungrouped member set per slide in the caller),
`selectionPaneRows(shapes)` (z-order, top first),
`moveShapeInZOrder`.

Server (auto-MCP): `presentations.shapeGallery`,
`presentations.insertShape` (preset → shape on a slide),
`presentations.applyShapeStyle` (quick style / fill / outline /
effects patch), `presentations.arrangeShapes` (align / distribute /
rotate / flip / group / ungroup over shape ids).

PPTX: export writes the preset geometry (`prst`) for every gallery
shape, gradient fill, dash style, line cap/join and arrowheads via
XML injection into `a:spPr`/`a:ln`; effects (outer shadow, glow,
reflection, soft edge, bevel, 3-D scene rotation) injected as
`a:effectLst`/`a:scene3d`. Picture/texture fills render on canvas;
PPTX carries the solid fallback colour (annotated). Import parses
`prst` back into `geometry`, gradient stops/angle, dash, cap/join,
arrowheads and effect presence.

## Verification

Unit tests `tests/unit/slide-drawing.test.ts`; slide-smoke slice-8
checks incl. PPTX round-trip of geometry/gradient/dash/arrows/
effects; i18n EN/CS/SK keys; Biome; bun-build panel + server.
