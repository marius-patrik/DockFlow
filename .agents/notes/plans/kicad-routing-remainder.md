# KiCad routing remainder (slice 42)

Parity: `.agents/notes/parity/kicad.md` §5 Design rules / Routing. Custom design
rules landed slice 35; this slice closes the placement/routing remainder
that was panel- or canvas-pending after slice 23.

## Contract

Engine (`src/lib/kicad/routing.ts`, pure over the board model):

- `predefinedSizeChoices(setup, net)` — track-width, via-size and
  diff-pair-dimension choices, net-class entry first, then the setup's
  predefined lists; every entry labelled with its source.
- `placeVia(..., sizeOverride?)` — a picked predefined via size wins over
  net-class/board defaults; microvia laser size still wins.
- `shoveTracks` — push-and-shove moves tracks **and vias** (a pushed via
  carries track endpoints coincident with its centre); pads stay blocked.
  Corner smoothing (heal) runs after, as before.
- `optimizeRoutePoints(points, {optimize, removeRedundant})` —
  removeRedundant drops duplicate/collinear intermediate points; optimize
  additionally collapses a dogleg whose endpoints are axis/diagonal
  aligned into the direct segment.
- `snapRoutePoint(board, point, enabled, radiusMm)` — nearest pad centre
  within radius when snap is on, else the point unchanged.
- `midRouteVia(board, at, netId, viaType, fromLayer, setup, size?)` —
  places the via, reports the layer routing continues on (the via's far
  layer) and the next type in the cycle.
- `netHighlightView(board, highlightNet, colourOverrides, isolated)` —
  per-net `{colour, alpha, visible}`: override colour (validated hex)
  wins, highlighted net full alpha, others dimmed, isolated hides others.
- `tuneDiffPairSkew(board, base, settings)` — dedicated skew tool: finds
  the pair, meanders the shorter side's longest segment toward the longer
  side's length, reports skew before/after; refuses with a reason when
  the pair or a tunable segment is missing.

Server (`src/server/kicad-routing.ts`, auto-MCP `kicad.routing.*`):
`predefinedSizes`, `optimizePath`, `midRouteVia`, `netHighlight`,
`tuneSkew`; `placeVia`/`route` accept the picked via size and the
snap/optimize/remove-redundant options.

Panel: Routing sidebar gains predefined via-size and diff-pair pickers,
snap/optimize/remove-redundant toggles, net colour override + isolated
view controls, and a per-pair "Tune skew" action — all strings via
`kicadRouting` i18n (EN/CS/SK), every control adjustable, no dead state:
pickers drive the canvas via/route tools, toggles drive route commit,
highlight state drives canvas track/via/pad rendering. Canvas: `V`
mid-route places a via at the cursor, switches the active layer and
continues the route from the via; `Shift+V` cycles the via type.

Verification: `tests/unit/kicad-routing.test.ts` slice-42 cases +
`scripts/kicad-smoke.ts` slice-42 checks (engine + MCP projection).
Live-client verification pending (not claimed).
