# CAD surfaces: creation, boundary editing, depth & analysis — contract (Fusion parity §5, slice 32) <!-- req:cad-surfaces-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-surfaces-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §5. No new dependencies;
the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry
authority. Two pure engines share the `cad.surface.*` router:
`packages/client/src/lib/cad/surfaces.ts` (creation + boundary editing) and
`packages/client/src/lib/cad/surface.ts` (depth operations + analysis);
both are junk-tolerant and never throw. Existing surface features
(extrude/revolve/loft/patch/offset/stitch/unstitch/reverse-normal/
thicken) stay; slice 32 adds the operations below as first-class
timeline features. All fields are optional — old saves valid.

## Survivor semantics (both slice-32 halves, as merged in code) <!-- req:cad-surfaces-0003 -->

The two halves coexist; neither supersedes the other. Where they <!-- req:cad-surfaces-0004 -->
overlap, the model is the union and the kernel dispatches on fields:

- **Sweep** has two kinds. `surfaceSweep` (`CadSurfaceSweepFeature`): <!-- req:cad-surfaces-0005 -->
  profile sketch (`sketchId`) swept along a 3D `path` as a sheet,
  optional `railScale` (guide rails scale the profile between path
  start/end). `sweepSurface` (`CadSweepSurfaceFeature`): open
  `profile` polyline (or `sketchId` profile entities in order),
  `path` polyline, `rails[]` polylines, `orientation:
  tangent | fixed`, and `operation: CadBooleanOperation`
  (`new | join | cut | intersect`; the kernel combines the swept
  sheet with the current body by that operation, defaulting to
  `new` when absent in stored JSON). A rail pins the profile end (first rail) /
  start (second rail) at every path station: section points blend
  linearly between the path point and the rail point sampled by
  normalised arc length, so the section ends land exactly on the
  rails. The kernel routes both kinds to `surface_sweep_tool`.
- **Patch** is one kind with both field sets. Legacy: closed sketch <!-- req:cad-surfaces-0006 -->
  profile at height `z`, single named `edgeCondition`
  (`free|tangent|curvature`), `guidePoints` (internal points the
  patch must pass through; kernel lofts boundary → guide section →
  boundary, a domed patch). Boundary form: `boundary` closed loop
  filled instead of the sketch, per-segment `edgeConditions[]`
  (`g0|g1|g2`, the union type also admits the named spellings),
  `guides[]` internal guide polylines, `guidePoints[]` interior
  raised to them. The condition sets the interior ring's height
  fraction toward the centre (g0 = position only, 1/2; g1 tangent,
  1/4; g2 curvature, 1/8), so higher continuity keeps the surface
  flatter against that edge.
- **Ruled** is one kind, two sources: `sections` (exactly two <!-- req:cad-surfaces-0007 -->
  section sketches) or `edgeA`/`edgeB` polylines;
  `directionType: normal | tangent | sweep` recorded, plus
  `operation: CadBooleanOperation` (`new | join | cut |
  intersect`; the kernel combines the ruled sheet with the
  current body by that operation, defaulting to `new` when
  absent in stored JSON). Normal =
  arc-length correspondence between the edges. Tangent =
  correspondence shifted by `tangentShift` (fraction of edge B,
  default 0.25, clamped 0..0.9) so rulings meet edge B tangentially
  offset. Sweep = edge B first translated along `direction` by
  `distance`, then ruled. Kernel ruled loft; direction shifts the
  second section.
- **Trim** is one kind, two modes: origin plane (`plane` XY/XZ/YZ + <!-- req:cad-surfaces-0008 -->
  `offset`, `keep: positive|negative|both`) or tool (`tool:
  curve | sketch | face | plane`, `keepSide: inside | outside |
  both`). Curve = closed polyline loop (prism tool); sketch =
  closed sketch profile at `z` (prism tool); face = named bbox
  extreme face plane (`face`); plane = `planePoint` +
  `planeNormal`. Inside = tool interior / negative half-space,
  outside = complement, both = both pieces kept.
- **Untrim** is implemented: `untrimSurface` with <!-- req:cad-surfaces-0009 -->
  `targetFeatureId` of a trim feature restores the shape snapshot
  taken immediately before that trim in the timeline
  (stored-boundary restore). Recompute keeps a pre-feature shape
  snapshot per feature id; an untrim whose target has no pre-trim
  body errors and the previous body is kept.
- **Extend** is one kind with both field sets: `distance` + <!-- req:cad-surfaces-0010 -->
  `extensionType` (`natural|linear`) extends the sheet boundary
  (kernel scales planar sheets about their centroid, offsets
  others); `edge: north | south | east | west` (bbox edge of the
  current sheet) or explicit `edgePoints` polyline selects the
  boundary, `toPoint` extends until the edge reaches that point's
  projection along the extension direction, optional `direction`.
  Natural = per-point radial continuation from the sheet centre;
  linear = one straight direction for every edge point. Kernel
  lofts a strip from the boundary edge to the extended edge and
  fuses it to the sheet.
- **Depth-only kinds**: `surfaceFillet` / `surfaceChamfer` dress the <!-- req:cad-surfaces-0011 -->
  shared edges of a stitched sheet body (radius / distance; kernel
  fillet/chamfer over all edges); `splitSurface` splits the sheet
  by origin plane (`plane` + `offset`) keeping both sides.

## Engines <!-- req:cad-surfaces-0012 -->

Creation (`surfaces.ts`): `surfaceCatalogue()` (kinds, orientations, <!-- req:cad-surfaces-0013 -->
edge conditions, direction/extension types, keep sides, trim tools,
extend edges); `resolveSweepSurface / resolvePatch / resolveRuled /
resolveTrim / resolveExtend` (effective inputs + warnings: clamp/
drop junk points, warn on <2-point rails, guide points outside the
boundary bbox, edge-condition count mismatch, zero extend distance,
unknown enum values fall back); `samplePolyline(points, t)`,
`resamplePolyline(points, count)`, `sweepSections(feature)`
(section polylines the kernel lofts), `patchRingBlend(condition)`.

Depth + analysis (`surface.ts`): `surfaceCatalogue()` (operations, <!-- req:cad-surfaces-0014 -->
patch edge conditions, ruled direction types, keeps, extension
types, planes); `resolveSurface(feature)` validating each feature
(warnings, never throws); continuity analysis (G0/G1/G2 from edge
angle + curvature delta); zebra/curvature-comb stripe plan; project
curve to plane and wrap curve onto cylinder (arc-length preserving);
silhouette split-line points for a pull direction; surface-body
browser inventory (visibility/appearance per body).

## Kernel (`packages/server/src/cad/kernel.py`) <!-- req:cad-surfaces-0015 -->

- Sweep (both kinds): loft (`BRepOffsetAPI_ThruSections`, ruled) <!-- req:cad-surfaces-0016 -->
  through the rail-blended sections.
- Patch with boundary: fan of planar faces boundary → interior ring <!-- req:cad-surfaces-0017 -->
  (per-segment condition blend) → centre; guide points replace /
  raise the centre, guide polylines contribute their points as
  interior vertices. Planar boundary + no guides = exact loop area.
- Ruled: resample both edges to a common count, loft ruled between <!-- req:cad-surfaces-0018 -->
  the two edge wires (direction type transforms correspondence /
  edge B first, per model above).
- Trim: prism / half-space common-cut-splitter against the sheet; <!-- req:cad-surfaces-0019 -->
  area must stay positive or the feature errors and the previous
  body is kept (existing error-state rule).
- Untrim: restores the pre-trim snapshot of its target trim. <!-- req:cad-surfaces-0020 -->
- Extend: strip loft + fuse (above). Split: split body keep-both. <!-- req:cad-surfaces-0021 -->
  Surface fillet/chamfer: fillet/chamfer body over all edges.

## Server (auto-MCP, one `cad.surface.*` router) <!-- req:cad-surfaces-0022 -->

Depth/analysis half (`packages/server/src/cad-surface.ts`, plain <!-- req:cad-surfaces-0023 -->
names): `catalogue`, `resolve`, `continuity`, `zebra`, `project`,
`wrap`, `silhouette`, `browser`. Creation half
(`packages/server/src/cad-surfaces.ts`, spread into the same router):
`creationCatalogue`, `resolveSweep`, `resolvePatch`, `resolveRuled`,
`resolveTrim`, `resolveExtend`. Bounded zod for the kinds / optional
patch fields in `cad-input.ts`; recompute passes through.

## Panel <!-- req:cad-surfaces-0024 -->

Surface section in the CAD sidebar: operation/kind picker, <!-- req:cad-surfaces-0025 -->
parameters (size / distance inputs, orientation / edge-condition /
direction-type / keep-side / extension-type selects), add-feature,
resolved readout + warnings, analysis readouts. EN/CS/SK
`cadSurface.*` / `cadSurfaces.*`.

## Preserved contract detail (former plan: cad-surfaces.md; disposition: preserved) <!-- req:cad-surfaces-0026 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-surfaces-0027 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD surfaces: creation + boundary editing (parity §5, slice 32) <!-- req:cad-surfaces-0028 -->

Contract for the Fusion 360 §5 boxes: sweep surface with rails, patch <!-- req:cad-surfaces-0029 -->
with tangent/curvature edge conditions, patch with internal guides,
ruled surface direction types, trim, untrim, extend. No new
dependencies; the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry
authority and `packages/client/src/lib/cad/surfaces.ts` is the pure catalogue /
resolution engine shared by panel, server procedures (auto-MCP) and
tests. Based on `dev` (slice 31 has no branch/scope in the repo yet —
TODO18 still reads "31 next"; this slice touches no §4 bodies boxes).

### Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid) <!-- req:cad-surfaces-0030 -->

New feature kinds (append-only): <!-- req:cad-surfaces-0031 -->

- `sweepSurface`: open `profile` polyline (or `sketchId` profile <!-- req:cad-surfaces-0032 -->
  entities in order), `path` polyline, `rails[]` polylines,
  `orientation: tangent | fixed`, `operation`. A rail pins the
  profile end (first rail) / start (second rail) at every path
  station: section points blend linearly between the path point and
  the rail point sampled by normalised arc length, so the section
  ends land exactly on the rails.
- `ruledSurface`: `edgeA` / `edgeB` polylines, <!-- req:cad-surfaces-0033 -->
  `directionType: normal | tangent | sweep`, optional `direction`
  vector + `distance`, `operation`. Normal = arc-length
  correspondence between the edges. Tangent = correspondence shifted
  by `tangentShift` (fraction of edge B, default 0.25, clamped) so
  rulings meet edge B tangentially offset. Sweep = edge B first
  translated along `direction` by `distance`, then ruled.
- `trimSurface`: `tool: curve | sketch | face | plane`, <!-- req:cad-surfaces-0034 -->
  `keepSide: inside | outside | both`. Curve = closed polyline loop
  (prism tool); sketch = closed sketch profile at `z` (prism tool);
  face = named bbox extreme face plane (`face`); plane =
  `planePoint` + `planeNormal`. Inside = tool interior / negative
  half-space, outside = complement, both = both pieces kept.
- `untrimSurface`: `targetFeatureId` of a trim feature; restores the <!-- req:cad-surfaces-0035 -->
  shape snapshot taken immediately before that trim in the timeline
  (stored-boundary restore, not arbitrary B-rep untrim).
- `extendSurface`: `edge: north | south | east | west` (bbox edge of <!-- req:cad-surfaces-0036 -->
  the current sheet) or explicit `edgePoints` polyline,
  `distance` or `toPoint` (extend until the edge reaches that
  point's projection along the extension direction),
  `extensionType: natural | linear`, optional `direction`.

  linear = one straight direction for every edge point.

`CadPatchFeature` gains optional fields (legacy sketch patch <!-- req:cad-surfaces-0037 -->
unchanged when absent):

- `boundary`: closed loop polyline filled by the patch. <!-- req:cad-surfaces-0038 -->
- `edgeConditions[]`: `g0 | g1 | g2` per boundary segment. The <!-- req:cad-surfaces-0039 -->
  condition sets the interior ring's height fraction toward the
  centre (g0 = position only, 1/2; g1 tangent, 1/4; g2 curvature,
  1/8), so higher continuity keeps the surface flatter against
  that edge.
- `guides[]`: internal guide polylines; `guidePoints[]`: internal <!-- req:cad-surfaces-0040 -->
  points the patch passes through (interior raised to them).

### Engine (`packages/client/src/lib/cad/surfaces.ts`) <!-- req:cad-surfaces-0041 -->

- `surfaceCatalogue()`: kinds, orientations, edge conditions, <!-- req:cad-surfaces-0042 -->
  direction/extension types, keep sides, trim tools, extend edges.
- `resolveSweepSurface / resolvePatch / resolveRuled / resolveTrim / <!-- req:cad-surfaces-0043 -->
  resolveExtend`: effective inputs + warnings, junk-tolerant, never
  throws (clamp/drop junk points, warn on <2-point rails, guide
  points outside the boundary bbox, edge-condition count mismatch,
  zero extend distance, unknown enum values fall back).
- `samplePolyline(points, t)`, `resamplePolyline(points, count)`, <!-- req:cad-surfaces-0044 -->
  `sweepSections(feature)` (section polylines the kernel lofts),
  `patchRingBlend(condition)` shared with tests.

- Sweep: loft (`BRepOffsetAPI_ThruSections`, ruled) through the <!-- req:cad-surfaces-0045 -->
  rail-blended sections.

- Untrim: recompute keeps a pre-feature shape snapshot per feature <!-- req:cad-surfaces-0046 -->
  id; untrim restores the snapshot of its target trim.
- Extend: loft a strip from the boundary edge to the extended edge <!-- req:cad-surfaces-0047 -->
  and fuse it to the sheet.

### Server (auto-MCP, `cad.surface.*`) <!-- req:cad-surfaces-0048 -->

- `catalogue`, `resolveSweep`, `resolvePatch`, `resolveRuled`, <!-- req:cad-surfaces-0049 -->
  `resolveTrim`, `resolveExtend`. Bounded zod for the new kinds /
  optional patch fields in `cad-input.ts`; recompute passes through.

Surfaces section in the CAD sidebar: kind select, size / distance <!-- req:cad-surfaces-0050 -->
inputs, orientation / edge-condition / direction-type / keep-side /
extension-type selects, resolved readout + warnings, add button.
EN/CS/SK under `cadSurfaces.*`.

### Parity flips (§5, 7 boxes) <!-- req:cad-surfaces-0051 -->

Sweep surface with rails; patch tangent/curvature edge conditions; <!-- req:cad-surfaces-0052 -->
patch internal guides; ruled direction types; trim keep sides;
untrim; extend. Honest partials: rails/guides/edges are polylines
(sketch-curve rails pending); patch is a faceted fan (condition
blend, not a true G1/G2 filling surface); trim face tool is a bbox
extreme face plane (click-picked face pending); untrim restores the
stored pre-trim boundary of the named trim feature; extend edge is
a bbox side or explicit polyline.
