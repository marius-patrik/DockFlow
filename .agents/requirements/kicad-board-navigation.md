# KiCad board navigation, inspect, measure, find (slice 40)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §5. Canvas gesture wiring for box select, click cycling and the visibility toggles is the slice-44 contract in [kicad-board-canvas.md](kicad-board-canvas.md).

## Engine (`packages/client/src/lib/kicad/board-navigation.ts`, pure)

- **Item catalogue** — every board item as `{uuid, kind, label,
  layer, netId?, bounds, centre}`: footprint, pad (uuid
  `<fp>:pad:<n>`), track, via, zone, graphic, text (graphic with
  text). Bounds from courtyard/pad size/track width/via size/zone
  polygon/graphic start-end, rotation-aware for footprints.
- **Selection filter** — `{kinds, layers}` junk-tolerant
  normalisation (unknown kinds dropped, empty = all); `filterItems`
  applies it; counts per kind for the panel.
- **Box select** — rect + mode `intersect|contain`, filter applied,
  returns uuids in catalogue order.
- **Click cycling** — items whose bounds contain the point, filter
  applied, smallest area first (pad before footprint before zone);
  `cycleAtPoint(board, point, filter, currentUuid)` returns the
  next after current, wrapping; null when nothing hit.
- **Find** — diacritics-folded search over footprint reference/
  value/libId, net names, graphic text, zone names; ranked
  exact > prefix > substring, then label; each hit carries kind,
  label, centre, bounds and uuid/netId for jump + highlight.
  Empty query returns no hits; cap 100.
- **Measure** — distance/dx/dy/angle between two points; snap
  points to grid (configurable pitch, 0 = off) or to the nearest
  pad centre / track endpoint / via centre within a threshold
  (feature snap wins over grid), reporting what each point snapped
  to.
- **Net inspector** — per net: pads (ref.pad), track count +
  total length + per-layer length, vias, zones, bounding box.
- **Length inspector** — per net routed length split by layer and
  width; board totals.
- **Clearance inspector** — minimum edge-to-edge distance from an
  item to items on other nets (bounds-based, stated), nearest
  neighbour named; same-net items excluded.
- **Zoom fit** — view `{x, y, scale}` fitting a bounds rect (board
  or selection) into a viewport with margin, scale clamped;
  board bounds from the item catalogue.
- **Visibility toggles** — ratsnest / zone fill / footprint text
  state model with junk-tolerant normalisation (panel + future
  canvas consumers).

## Server (auto-MCP `kicad.navigation.*`)

`catalogue`, `filter`, `boxSelect`, `cycle`, `find`, `measure`,
`inspectNet`, `inspectLength`, `inspectClearance`, `zoomFit` —
bounded zod inputs over the shared `boardInput`.

## Panel

Board sidebar **Navigate & inspect** section: find input + ranked
results (click selects footprint / highlights net and jumps the
view), selection-filter kind toggles with counts, measure readout
between the selected footprint and the last find hit (snap
toggle), net inspector for the highlighted/selected net, length
totals, clearance readout for the selection, zoom-to-fit board /
selection buttons. EN/CS/SK `kicadNavigation.*`.

## Verification

Unit tests `.dev/tests/unit/kicad-board-navigation.test.ts`; smoke checks in `.dev/scripts/kicad-smoke.ts`.
