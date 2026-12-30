# CAD surfaces: creation + boundary editing (parity §5, slice 32)

Contract for the Fusion 360 §5 boxes: sweep surface with rails, patch
with tangent/curvature edge conditions, patch with internal guides,
ruled surface direction types, trim, untrim, extend. No new
dependencies; the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry
authority and `packages/client/src/lib/cad/surfaces.ts` is the pure catalogue /
resolution engine shared by panel, server procedures (auto-MCP) and
tests. Based on `dev` (slice 31 has no branch/scope in the repo yet —
TODO18 still reads "31 next"; this slice touches no §4 bodies boxes).

## Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid)

New feature kinds (append-only):

- `sweepSurface`: open `profile` polyline (or `sketchId` profile
  entities in order), `path` polyline, `rails[]` polylines,
  `orientation: tangent | fixed`, `operation`. A rail pins the
  profile end (first rail) / start (second rail) at every path
  station: section points blend linearly between the path point and
  the rail point sampled by normalised arc length, so the section
  ends land exactly on the rails.
- `ruledSurface`: `edgeA` / `edgeB` polylines,
  `directionType: normal | tangent | sweep`, optional `direction`
  vector + `distance`, `operation`. Normal = arc-length
  correspondence between the edges. Tangent = correspondence shifted
  by `tangentShift` (fraction of edge B, default 0.25, clamped) so
  rulings meet edge B tangentially offset. Sweep = edge B first
  translated along `direction` by `distance`, then ruled.
- `trimSurface`: `tool: curve | sketch | face | plane`,
  `keepSide: inside | outside | both`. Curve = closed polyline loop
  (prism tool); sketch = closed sketch profile at `z` (prism tool);
  face = named bbox extreme face plane (`face`); plane =
  `planePoint` + `planeNormal`. Inside = tool interior / negative
  half-space, outside = complement, both = both pieces kept.
- `untrimSurface`: `targetFeatureId` of a trim feature; restores the
  shape snapshot taken immediately before that trim in the timeline
  (stored-boundary restore, not arbitrary B-rep untrim).
- `extendSurface`: `edge: north | south | east | west` (bbox edge of
  the current sheet) or explicit `edgePoints` polyline,
  `distance` or `toPoint` (extend until the edge reaches that
  point's projection along the extension direction),
  `extensionType: natural | linear`, optional `direction`.
  Natural = per-point radial continuation from the sheet centre;
  linear = one straight direction for every edge point.

`CadPatchFeature` gains optional fields (legacy sketch patch
unchanged when absent):

- `boundary`: closed loop polyline filled by the patch.
- `edgeConditions[]`: `g0 | g1 | g2` per boundary segment. The
  condition sets the interior ring's height fraction toward the
  centre (g0 = position only, 1/2; g1 tangent, 1/4; g2 curvature,
  1/8), so higher continuity keeps the surface flatter against
  that edge.
- `guides[]`: internal guide polylines; `guidePoints[]`: internal
  points the patch passes through (interior raised to them).

## Engine (`packages/client/src/lib/cad/surfaces.ts`)

- `surfaceCatalogue()`: kinds, orientations, edge conditions,
  direction/extension types, keep sides, trim tools, extend edges.
- `resolveSweepSurface / resolvePatch / resolveRuled / resolveTrim /
  resolveExtend`: effective inputs + warnings, junk-tolerant, never
  throws (clamp/drop junk points, warn on <2-point rails, guide
  points outside the boundary bbox, edge-condition count mismatch,
  zero extend distance, unknown enum values fall back).
- `samplePolyline(points, t)`, `resamplePolyline(points, count)`,
  `sweepSections(feature)` (section polylines the kernel lofts),
  `patchRingBlend(condition)` shared with tests.

## Kernel (`packages/server/src/cad/kernel.py`)

- Sweep: loft (`BRepOffsetAPI_ThruSections`, ruled) through the
  rail-blended sections.
- Patch with boundary: fan of planar faces boundary → interior ring
  (per-segment condition blend) → centre; guide points replace /
  raise the centre, guide polylines contribute their points as
  interior vertices. Planar boundary + no guides = exact loop area.
- Ruled: resample both edges to a common count, loft ruled between
  the two edge wires (direction type transforms correspondence /
  edge B first, per model above).
- Trim: prism / half-space common-cut-splitter against the sheet;
  area must stay positive or the feature errors and the previous
  body is kept (existing error-state rule).
- Untrim: recompute keeps a pre-feature shape snapshot per feature
  id; untrim restores the snapshot of its target trim.
- Extend: loft a strip from the boundary edge to the extended edge
  and fuse it to the sheet.

## Server (auto-MCP, `cad.surface.*`)

- `catalogue`, `resolveSweep`, `resolvePatch`, `resolveRuled`,
  `resolveTrim`, `resolveExtend`. Bounded zod for the new kinds /
  optional patch fields in `cad-input.ts`; recompute passes through.

## Panel

Surfaces section in the CAD sidebar: kind select, size / distance
inputs, orientation / edge-condition / direction-type / keep-side /
extension-type selects, resolved readout + warnings, add button.
EN/CS/SK under `cadSurfaces.*`.

## Parity flips (§5, 7 boxes)

Sweep surface with rails; patch tangent/curvature edge conditions;
patch internal guides; ruled direction types; trim keep sides;
untrim; extend. Honest partials: rails/guides/edges are polylines
(sketch-curve rails pending); patch is a faceted fan (condition
blend, not a true G1/G2 filling surface); trim face tool is a bbox
extreme face plane (click-picked face pending); untrim restores the
stored pre-trim boundary of the named trim feature; extend edge is
a bbox side or explicit polyline.
