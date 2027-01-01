# KiCad board navigation, inspect, measure, find (slice 40) <!-- req:kicad-board-navigation-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §5. Canvas gesture wiring for box select, click cycling and the visibility toggles is the slice-44 contract in [kicad-board-canvas.md](kicad-board-canvas.md). <!-- req:kicad-board-navigation-0002 -->

## Engine (`plugins/pcb/functions/board-navigation.ts`, pure) <!-- req:kicad-board-navigation-0003 -->

- **Item catalogue** — every board item as `{uuid, kind, label, <!-- req:kicad-board-navigation-0004 -->
  layer, netId?, bounds, centre}`: footprint, pad (uuid
  `<fp>:pad:<n>`), track, via, zone, graphic, text (graphic with
  text). Bounds from courtyard/pad size/track width/via size/zone
  polygon/graphic start-end, rotation-aware for footprints.
- **Selection filter** — `{kinds, layers}` junk-tolerant <!-- req:kicad-board-navigation-0005 -->
  normalisation (unknown kinds dropped, empty = all); `filterItems`
  applies it; counts per kind for the panel.
- **Box select** — rect + mode `intersect|contain`, filter applied, <!-- req:kicad-board-navigation-0006 -->
  returns uuids in catalogue order.
- **Click cycling** — items whose bounds contain the point, filter <!-- req:kicad-board-navigation-0007 -->
  applied, smallest area first (pad before footprint before zone);
  `cycleAtPoint(board, point, filter, currentUuid)` returns the
  next after current, wrapping; null when nothing hit.
- **Find** — diacritics-folded search over footprint reference/ <!-- req:kicad-board-navigation-0008 -->
  value/libId, net names, graphic text, zone names; ranked
  exact > prefix > substring, then label; each hit carries kind,
  label, centre, bounds and uuid/netId for jump + highlight.
  Empty query returns no hits; cap 100.
- **Measure** — distance/dx/dy/angle between two points; snap <!-- req:kicad-board-navigation-0009 -->
  points to grid (configurable pitch, 0 = off) or to the nearest
  pad centre / track endpoint / via centre within a threshold
  (feature snap wins over grid), reporting what each point snapped
  to.
- **Net inspector** — per net: pads (ref.pad), track count + <!-- req:kicad-board-navigation-0010 -->
  total length + per-layer length, vias, zones, bounding box.
- **Length inspector** — per net routed length split by layer and <!-- req:kicad-board-navigation-0011 -->
  width; board totals.
- **Clearance inspector** — minimum edge-to-edge distance from an <!-- req:kicad-board-navigation-0012 -->
  item to items on other nets (bounds-based, stated), nearest
  neighbour named; same-net items excluded.
- **Zoom fit** — view `{x, y, scale}` fitting a bounds rect (board <!-- req:kicad-board-navigation-0013 -->
  or selection) into a viewport with margin, scale clamped;
  board bounds from the item catalogue.
- **Visibility toggles** — ratsnest / zone fill / footprint text <!-- req:kicad-board-navigation-0014 -->
  state model with junk-tolerant normalisation (panel + future
  canvas consumers).

## Server (auto-MCP `kicad.navigation.*`) <!-- req:kicad-board-navigation-0015 -->

`catalogue`, `filter`, `boxSelect`, `cycle`, `find`, `measure`, <!-- req:kicad-board-navigation-0016 -->
`inspectNet`, `inspectLength`, `inspectClearance`, `zoomFit` —
bounded zod inputs over the shared `boardInput`.

## Panel <!-- req:kicad-board-navigation-0017 -->

Board sidebar **Navigate & inspect** section: find input + ranked <!-- req:kicad-board-navigation-0018 -->
results (click selects footprint / highlights net and jumps the
view), selection-filter kind toggles with counts, measure readout
between the selected footprint and the last find hit (snap
toggle), net inspector for the highlighted/selected net, length
totals, clearance readout for the selection, zoom-to-fit board /
selection buttons. EN/CS/SK `kicadNavigation.*`.

## Verification <!-- req:kicad-board-navigation-0019 -->

Unit tests `.dev/tests/unit/kicad-board-navigation.test.ts`; smoke checks in `.dev/scripts/kicad-smoke.ts`. <!-- req:kicad-board-navigation-0020 -->

## Preserved contract detail (former plan: kicad-board-navigation.md; disposition: preserved) <!-- req:kicad-board-navigation-0021 -->

Contract detail from the former plan that the rows above do not carry <!-- req:kicad-board-navigation-0022 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for parity §5 PCB canvas/navigation + DRC-analysis inspect <!-- req:kicad-board-navigation-0023 -->
remainder (421 checked / 110 open on slice 39): selection filter by
type/layer, click cycling + drag-box selection, find footprint/net/
text with jump, measure with snap, net/clearance/length inspectors,
zoom-to-fit board/selection. No new dependencies, no profile
special cases; engine pure, panel renders, procedures auto-MCP.

### Parity flips <!-- req:kicad-board-navigation-0024 -->

§5: selection filter; find footprint/net/text; inspect <!-- req:kicad-board-navigation-0025 -->
net/clearance/length; measure with snap. Partials annotated:
click cycling + drag box (engine + procedures; canvas gesture
wiring pending), pan/zoom zoom-to-fit (fit engine + panel buttons;
canvas gesture parity pending), visibility toggles (state model;
canvas rendering pending).
