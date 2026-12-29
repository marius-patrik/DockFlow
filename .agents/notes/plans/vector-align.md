# Vector slice 27 — Align panel depth (§13)

Status: built (parity 418 → 420 checked / 294 open) 2026-12-27. Parity: `.agents/notes/requirements/illustrator.md` §13
(Align panel + pixel-grid boxes). No new dependencies, no profile
special cases. Stacked on slice 26 (23+24+25+26+27 land together).

## Contract

Pure engine `packages/client/src/lib/illustrator/align-system.ts`:

- `alignObjects(doc, nodeIds, mode, options)` — modes
  left/centre-x/right/top/centre-y/bottom; align-to
  `selection | key-object | artboard` (key object = `keyNodeId`,
  stays put; artboard = `artboardId` or first board). Bounds source
  `geometric | preview | glyph` (glyph: text nodes use shaped glyph
  outline bounds when present, else geometric; non-text geometric).
  Optional `pixelGrid` snaps resulting positions to whole points.
  Locked nodes never move; unknown ids ignored; returns
  `{ document, movedIds, reference }` with the reference rect used.
- `distributeObjects(doc, nodeIds, axis, options)` — distribute by
  `centres | edges` (equal gaps between facing edges), optional fixed
  `spacing` value (gap between objects, anchored at the first object
  in axis order; key object anchors when given), align-to artboard
  distributes across the board. Locked nodes act as fixed anchors and
  are never moved. Returns `{ document, movedIds, gap }`.
- `snapToPixelGrid(doc, nodeIds)` — round node positions so bounds
  land on whole points.
- `alignCatalogue()` — modes/targets/bounds as data for panel/MCP.

Server (auto-MCP, in `illustrator-transforms.ts`):
`illustrator.alignOp` (align/distribute/pixel-snap, bounded input),
`illustrator.alignCatalogue`.

Panel: Align section in TransformPanel — align-to select
(selection/key object/artboard), key-object picker from selection,
bounds select (geometric/preview/glyph), pixel-grid toggle, six
align buttons, distribute centres/edges H/V, spacing value +
distribute-with-spacing, snap-to-pixel-grid button. EN/CS/SK strings
where the panel already localises; TransformPanel is currently
English-labelled like its neighbours, so labels follow that surface.

Verification: unit tests `.dev/tests/unit/illustrator-align-system.test.ts`,
illustrator-smoke checks, Biome, bun-build panel+server.
