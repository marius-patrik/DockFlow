# Vector path operations completion (slice 19, parity §6)

Contract for the §6 remainder that is pure geometry over the existing
document model. No new dependencies, no profile special cases; every
operation runs server-side over the shared pure engine and auto-projects
as an MCP tool (`dockflow_illustrator_*`), so agents get exactly the
panel's operations.

## Engine (`packages/client/src/lib/illustrator/path-operations.ts`)

- **Pathfinder options**: `{ precision, removeRedundantPoints,
  divideRemoveUnpainted, outlineRemoveUnpainted }`, junk-tolerant
  normalisation (precision 0..6 decimal places, Illustrator default
  remove-redundant on, unpainted removal on). Applied to Pathfinder
  pieces: coordinates snap to the precision grid, duplicate/collinear
  ring points and sub-precision sliver rings drop out, and Divide /
  Outline pieces whose operand carries no fill (Divide) or no stroke
  (Outline) are removed when the matching option is on.
- **Ring sanitising** (boolean robustness): duplicate consecutive
  points, coincident closing points and zero-area slivers are removed
  before/after booleans; self-intersecting and hole rings pass through
  Clipper2 unchanged in meaning.
- **Compound shape** (live Pathfinder): a group node carries
  `compoundShape: { op, rings }` — operands stay editable children,
  `rings` is the server-computed result of the shape-mode operation
  (unite/minusFront/minusBack/intersect/exclude). Evaluation renders
  the rings with the group's appearance (the front operand's at
  creation); Expand bakes the rings to a plain path, Release returns
  the operands, changing the operation recomputes. Recompute happens
  on create/change/expand through the server procedure, so the cached
  rings always match the operands at those moments.
- **Simplify**: `{ curvePrecision 0..100, angleThreshold 0..180,
  straightLines, auto }` over `simplifySubpaths`; angle threshold
  protects anchors whose turn angle exceeds it (corners survive);
  auto picks the precision that roughly halves the anchor count.
  Returns original/simplified anchor counts for the readout; the panel
  shows the original as a ghost overlay while previewing.
- **Average / reverse**: average horizontal/vertical/both (existing
  engine), reverse direction, and a direction readout
  (clockwise/counter-clockwise/open from signed area) for the
  Attributes-style display in the panel.
- **Split into grid**: rows/columns, row/column gutters, optional
  total width/height, optional guides. The selected object's bounds
  become a grid of rectangle paths carrying its appearance; guides
  land on the cell edges when requested.
- **Guides from path / release guides**: a selected path becomes a
  path-shaped guide (`GuideDef.points`, rendered as a polyline in the
  guide colour, excluded from evaluation/export like straight
  guides); releasing guides turns path guides back into path nodes
  and clears straight guides.
- **Trim marks**: crop-mark lines around the selection bounds (or the
  active artboard) with offset + length, as one stroked path node.
- **Expand gradient**: a linear-gradient fill expands to N band
  objects with interpolated solid fills along the gradient angle
  (mesh expansion is the same bands at higher count); radial expands
  to concentric rings. Pattern/brush/symbol/live-effect expansion
  already exists via Expand Appearance and friends.

## Server (`packages/server/src/illustrator-path-operations.ts`)

`pathfinderOptions` (normalise + apply to supplied pieces),
`compoundShape` (create/change-op/expand/release over a document),
`simplifyPath`, `averageReverse` (average axis / reverse / direction
readout), `splitIntoGrid`, `pathGuides` (make/release), `trimMarks`,
`expandGradient`. The existing `pathfinder` procedure gains optional
`options` + `painted` inputs applied through the same engine.

## Panel

New **Path** sidebar tab (`PathOpsPanel`): Pathfinder shape-mode and
pathfinder buttons (Alt-click a shape mode = compound shape), options
fields persisted per browser, Simplify controls with anchor-count
readout + show-original ghost, Average H/V/Both, Reverse + direction
readout, Split-into-grid fields, Make/Release guides, Trim marks,
Expand gradient count, compound-shape Expand/Release/op picker when a
compound shape is selected.

## Partials (annotated in parity)

Offset/Outline live effects already exist in the appearance stack;
expanded forms exist in the Object menu. Blend/envelope/rasterize/
flatten/expand-appearance boxes belong to §14/§16/§17 surfaces that
already ship; slice 19 flips only what it builds and verifies.
