# KiCad schematic canvas: pan/zoom, grid, snap, cursor, rulers (slice 42)

Contract for parity §2 "Canvas and navigation" remainder (430 checked /
101 open on slice 41, which built §1 project home): the five unchecked
canvas items — pan (middle-drag, space-drag, scroll), zoom to cursor
(wheel, pinch); grid spacing (mil/mm), dots/lines, show/hide; grid snap
for placement, wires and dragging with snap-override modifier; cursor
crosshair / small cross / full-sheet lines with coordinates readout;
rulers + coordinate status readout (absolute + relative origin).
Existing partials: middle/alt-drag pan, wheel zoom (unanchored, clamp
1–20), pinch scale-only, fixed dot grid over 0–300 mm, snap via
`toSheet`, cursor preference + status readout (slice 19/26). No new
dependencies, no profile special cases; engine pure, panel renders,
procedures auto-MCP. Stacked on slice 41 tip
(`agent/pcb-parity-slice41`, unmerged) so slices 37–42 land whole.

## Engine (`src/lib/kicad/schematic-canvas.ts`, pure)

- **View transforms** — `panView(view, dxPx, dyPx)`,
  `zoomAtPoint(view, anchorPx, factor)` (sheet point under the anchor
  stays fixed, scale clamped to the editor's MIN/MAX),
  `pinchView(view, prevMid, nextMid, distanceRatio)` (zoom anchored at
  the moving midpoint + two-finger pan in one transform),
  `wheelView(view, event, action)` (deltaMode line/page normalised;
  ctrl/meta wheel always zooms to cursor — trackpad pinch; plain wheel
  follows the wheel-action preference: zoom-to-cursor or scroll-pan),
  `screenToSheet` / `sheetToScreen`, `zoomPercent` (100% = 96/25.4).
- **Grid** — `gridStepMm(spacing, unit)` / `gridSpacingInUnit(mm, unit)`
  (mil/mm/inch), `visibleGrid(view, viewport, spacingMm)` returns the
  effective step (doubled until ≥4 px apart, capped count) and the
  viewport-clipped x/y line positions in sheet mm with major flags
  (every 5th), for dots or lines rendering at any pan/zoom.
- **Snap** — `snapSheetPoint(point, spacingMm, enabled, override)`:
  Alt held = override (unsnapped), matching KiCad; placement, wire
  endpoints and symbol dragging all route through it.
- **Cursor** — `cursorGeometry(style, sheetPoint, view, viewport)`
  returns screen-space segments: small cross (crosshair), full-sheet
  lines (full-crosshair), dot (small circle), arrow (native, no
  overlay).
- **Rulers + readout** — `rulerTicks(view, viewport, axis)` nice
  1/2/5×10^n steps with labels, minor ticks between;
  `coordinateReadout(point, relativeOrigin)` absolute + relative
  deltas + distance; relative origin set/reset is panel state.

## Preferences (`customisation.ts`)

`gridStyle: 'dots' | 'lines'`, `showGrid`, `showRulers` added to
`PcbPreferences` (normalised, persisted per account like the rest).
Grid spacing inputs in Preferences honour the measurement unit
(mm/mil/inch) instead of always mm.

## Server (auto-MCP `kicad.schematicCanvas.*`)

`zoomAt`, `wheel`, `pinch`, `grid`, `rulers`, `readout`, `snap`
(bounded zod inputs over the pure engine; view math is server-owned,
the client echoes it for latency).

## Panel

Schematic canvas: space-drag + middle-drag pan, scroll per preference,
ctrl/wheel + pinch zoom anchored at cursor/midpoint, Alt snap override,
viewport-clipped dot/line grid (show/hide + style), drawn cursor per
preference, top/left rulers with tick labels, bottom-left readout
(absolute + relative to origin; `O` sets origin at cursor, Shift+O
resets), zoom % in the readout. New **Canvas** sidebar section
(grid style/visibility, rulers, cursor style, snap toggle, origin
set/reset, zoom fit/100%) EN/CS/SK `pcbCanvas.*`; Preferences gains
the same grid controls. Board canvas keeps its slice 40 navigation.
