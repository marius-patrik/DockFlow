# KiCad PCB canvas & navigation (slice 44) <!-- req:kicad-board-canvas-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §5. <!-- req:kicad-board-canvas-0002 -->

Contract: slice 40's navigation engine (`board-navigation.ts`) gets its <!-- req:kicad-board-canvas-0003 -->
canvas consumers in `BoardEditor`, closing the gesture/visibility
remainders of parity §5 "PCB canvas and navigation".

- Pure view maths in `plugins/pcb/functions/board-canvas.ts`: anchored zoom <!-- req:kicad-board-canvas-0004 -->
  (board point under cursor stays put, scale clamped), pan, screen↔board
  conversion with optional mirror flip about a board axis, copper-layer
  cycling, layer-pair swap, drag-box rect + mode (left→right contain,
  right→left intersect, KiCad convention), click-vs-drag threshold.
- Canvas gestures: wheel zoom anchored at cursor; drag on empty canvas <!-- req:kicad-board-canvas-0005 -->
  (or Shift-drag anywhere) box-selects through `boxSelect` with the
  Navigate & inspect kind filter, Shift adds to the selection; a click
  cycles overlapping items smallest-first through `cycleAtPoint`
  (repeated clicks walk pad → footprint → track → zone); box overlay
  drawn live, solid = contain, dashed = intersect.
- Keys on the focused canvas: PageUp/PageDown cycle copper layers, <!-- req:kicad-board-canvas-0006 -->
  Shift+PageUp swaps the routing layer pair, Home fits the board,
  End fits the selection, M mirrors the board view for bottom-side work.
- Visibility state (ratsnest / zone fill / footprint text) lifts to <!-- req:kicad-board-canvas-0007 -->
  `BoardEditor` and is consumed by the renderer: ratsnest lines skipped,
  zone fill suppressed to outline-only, footprint references hidden.
  `BoardNavigationSection` keeps the toggles as controlled props.
- Flip mirrors rendering and pointer conversion about the board <!-- req:kicad-board-canvas-0008 -->
  catalogue centre; footprint glyphs counter-mirror so pads stay true.

Verification: `.dev/tests/unit/kicad-board-canvas.test.ts` (anchored-zoom <!-- req:kicad-board-canvas-0009 -->
invariant, flip round-trip, layer cycling/pair, box mode) plus the
slice-40 navigation suite; parity §5 rows updated with evidence.

## Preserved contract detail (former plan: kicad-board-canvas.md; disposition: preserved) <!-- req:kicad-board-canvas-0010 -->

Contract detail from the former plan that the rows above do not carry <!-- req:kicad-board-canvas-0011 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### PCB canvas & navigation (slice 44) <!-- req:kicad-board-canvas-0012 -->
