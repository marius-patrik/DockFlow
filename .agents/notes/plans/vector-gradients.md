# Vector slice 22 — Gradients depth (§8)

Status: built 2026-12-27 (parity 361 → 372/714, 11 boxes flipped; §8 Gradients complete). Parity: `.agents/notes/parity/illustrator.md` §8
Gradients (stops/midpoints, annotator, Gradient tool, freeform
points/lines, gradient mesh + Mesh tool, expand/release, stroke
gradient modes, dither, global/spot stops). Patterns and colour
management stay open for later slices.

## Contract

### Model (`src/lib/illustrator/model.ts`, back-compatible)

- `GradientStop` gains `midpoint?: number` (0..1 position of the
  midpoint diamond between this stop and the next; absent = 0.5)
  and `tint?: number` (0..100 tint of a linked global/spot swatch).
- `GradientPaint.gradientType` widens to
  `'linear' | 'radial' | 'freeform' | 'mesh'`.
- `GradientPaint` gains optional fields, all normalised junk-tolerant
  in `normalizeAppearance` (via `normalizePaint`):
  - `vector?: { x1, y1, x2, y2 }` — annotator endpoints in
    bounds-normalised coordinates (0..1 across the object bounds,
    may exceed); linear direction/length and radial centre/radius
    derive from it when present, `angle` stays in sync.
  - `focal?: { x, y }` — radial focal point, bounds-normalised.
  - `dither?: boolean` — deterministic dither noise when sampling.
  - `strokeMode?: 'within' | 'along' | 'across'` — how a gradient
    on a stroke maps (within = object bounds, along/across =
    stroke-local coordinates supplied by the renderer sampling).
  - `freeform?: { mode: 'points' | 'lines', spread: number,
    points: FreeformPoint[], lines: FreeformLine[] }` where a point
    is `{ id, x, y, color, opacity, swatchId? }` (bounds-normalised)
    and a line is `{ id, stops: FreeformPoint[] }` (connected colour
    stops along a polyline).
  - `mesh?: { rows, cols, points: MeshPoint[] }` where a mesh point
    is `{ id, x, y, color, opacity, swatchId?, handleIn?, handleOut? }`
    on a rows×cols grid (bounds-normalised positions, handles are
    falloff offsets).

### Engine (`src/lib/illustrator/gradients.ts`, pure)

- Stops: `addGradientStop(paint, offset)` (colour sampled at the
  offset), `removeGradientStop` (min 2 kept), `moveGradientStop`,
  `setGradientStop` (colour/opacity/location/midpoint/swatch link
  preserving spot identity + tint), `reverseGradient`,
  `sampleGradientStops(stops, t, swatches)` with midpoint easing
  (piecewise: t below midpoint maps into first half).
- Geometry: `gradientVector(paint, bounds)` resolved endpoints,
  `setGradientVector(paint, vector)` (angle sync), annotator model
  `gradientAnnotator(paint, bounds)` → endpoints, stop positions and
  midpoint diamonds in document coordinates for canvas rendering;
  `applyGradientDrag(paint, from, to, bounds)` (Gradient tool G).
- Freeform: `addFreeformPoint/moveFreeformPoint/deleteFreeformPoint`,
  `addFreeformLine/addFreeformLineStop/moveFreeformLineStop/
  deleteFreeformLine`, `sampleFreeform(paint, u, v, swatches)`
  inverse-distance weighting with spread exponent; line stops act
  as points plus segment-distance falloff.
- Mesh: `createGradientMesh(rows, cols, baseColor, appearance,
  highlight)` (highlight = centre point lightened), `meshPointOp`
  (add row/col at position, move, delete row/col, colour, handles),
  `sampleMesh(paint, u, v, swatches)` bilinear over the grid with
  handle falloff, `expandMesh(doc, nodeId)` → grid of filled cell
  paths, `releaseMesh` status (mesh paint → linear gradient).
- Document ops: `applyGradientToSelection(doc, nodeIds, paint,
  target)` (fill/stroke), `setGradientOnNode(doc, nodeId, itemId,
  paint)`, `gradientPaintAt` sampling shared with
  `appearance.paintColorAt` (vector/focal/freeform/mesh/dither/
  stroke modes honoured there so WebGPU triangulation, canvas,
  print raster and SVG agree).

### Rendering / export

- `paintColorAt`: linear uses vector when present; radial uses
  focal + aspect; freeform/mesh sample in bounds-normalised space;
  dither adds deterministic hash noise (±1/255) when enabled;
  stroke `along`/`across` use caller-supplied stroke-local
  coordinates when provided via the optional sampling context.
- SVG export: linear/radial emit resolved vector/focal geometry and
  midpoint-expanded stops; freeform/mesh emit a sampled grid of
  cells clipped to the shape plus `data-dockflow-gradient` JSON for
  lossless re-import; import parses that attribute back.
- Canvas2D fallback: freeform/mesh fall back to sampled colour;
  WebGPU path already samples per-vertex via `paintColorAt`.

### Server (`src/server/illustrator-gradients.ts`, auto-MCP)

`illustrator.gradientOp` (stop add/remove/move/set, reverse,
vector, focal, dither, stroke mode, type switch),
`illustrator.freeformOp` (points/lines/spread),
`illustrator.meshOp` (create/point/expand/release),
`illustrator.gradientSample` (sample at u/v or document point),
`illustrator.applyGradient` (selection fill/stroke). All over the
shared pure engine, document in/out, zod-bounded.

### Panel

- Gradient editor in Appearance panel paint editor: type select
  (linear/radial/freeform/mesh), stop bar with draggable stops +
  midpoint diamonds, click bar to add stop, selected-stop colour/
  opacity/location/midpoint/swatch-link controls, delete stop,
  reverse, angle/aspect, dither toggle, stroke-mode select (stroke
  items), freeform mode/spread + point/line lists, mesh rows/cols/
  appearance/highlight + point colour editing.
- Gradient tool (G) + Mesh tool (U) in the toolbar: G drag on
  canvas sets the vector on the selected object's gradient (creates
  one if needed) with annotator overlay (endpoints, stops,
  midpoints) rendered while the tool is active or a gradient item
  is selected; U click adds/moves mesh points on a mesh-painted
  selection (creates mesh from fill colour otherwise).

No new dependencies, no profile special cases.
