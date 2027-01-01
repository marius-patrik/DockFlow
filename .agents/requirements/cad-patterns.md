# CAD patterns & mirror depth — contract (Fusion parity §4, slice 30) <!-- req:cad-patterns-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-patterns-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §4 ("Patterns and mirror").
No new dependencies; the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry
authority and  is the pure catalogue /
instance-resolution engine shared by panel, server procedures
(auto-MCP) and tests. Circular pattern + instance suppression are
the base this depth completes.

## Model (`plugins/cad/functions/cad-types.ts`, all optional — old saves valid) <!-- req:cad-patterns-0003 -->

`CadMirrorFeature` gains: <!-- req:cad-patterns-0004 -->

- `planePoint` + `planeNormal`: arbitrary mirror plane (wins over the <!-- req:cad-patterns-0005 -->
  legacy `plane`/`offset` origin plane when both are present).
- `face`: `top | bottom | front | back | left | right` — mirror about <!-- req:cad-patterns-0006 -->
  the body's planar extreme face on that side (kernel bbox face).
- `targetType`: `feature | body | component` (type selector; the <!-- req:cad-patterns-0007 -->
  design has one body, so body/component mirror the whole shape and
  feature mirrors the shape as built — recorded for reference
  tracking, geometry identical today).

`CadPatternFeature` gains: <!-- req:cad-patterns-0008 -->

- `patternType: 'path'` joins `rectangular | circular`. <!-- req:cad-patterns-0009 -->
- `spacingType`: `spacing | extent` — rectangular `extent` is the <!-- req:cad-patterns-0010 -->
  total span per direction (spacing = extent / (count − 1)); path
  extent is the total arc length covered.
- `directions`: `[dir1, dir2]` unit-ish vectors for the two <!-- req:cad-patterns-0011 -->
  rectangular directions (default +X / +Y; third count still +Z).
- `path`: polyline points for path pattern; `count` instances placed <!-- req:cad-patterns-0012 -->
  by arc length, `spacing` (scalar in `pathSpacing`) or extent.
- `orientation`: `tangent | fixed` for path instances — tangent <!-- req:cad-patterns-0013 -->
  rotates each copy so +X follows the path direction at its station
  (rotation about the axis perpendicular to +X and the tangent);
  fixed keeps the original orientation.
- `targetType` + `computeType`: `optimised | identical | adjust`. <!-- req:cad-patterns-0014 -->
  Identical/optimised transform copies of the shape as built; adjust
  re-derives each instance from the current shape at recompute (same
  geometry in a single-body timeline, different reference semantics —
  the engine readout states which). Nested patterns (pattern of
  pattern) compose through the timeline; the engine's
  `composeInstances` multiplies instance transforms for readouts.

## Engine () <!-- req:cad-patterns-0015 -->

- `patternCatalogue()`: pattern types, spacing types, orientations, <!-- req:cad-patterns-0016 -->
  target/compute types, mirror faces as data for panel/MCP.
- `resolveMirror(feature)`: effective plane point/normal (normalised), <!-- req:cad-patterns-0017 -->
  source (`arbitrary | face | origin`), warnings (zero normal,
  face + arbitrary both set).
- `resolvePattern(feature)`: instance list <!-- req:cad-patterns-0018 -->
  `{ index, translation, rotationAxis?, rotationAngleDeg, suppressed }`
  for rectangular (spacing/extent, directions), circular and path
  (arc-length stations, tangent rotation), totals + warnings
  (counts clamped 1..100/dir, path needs ≥2 points, extent with
  count 1). Junk-tolerant, never throws.
- `composeInstances(outer, inner)`: nested-pattern instance product. <!-- req:cad-patterns-0019 -->
- `pathStations(path, count, spacingType, spacing)`: arc-length <!-- req:cad-patterns-0020 -->
  sampling shared with tests.

## Kernel (`packages/server/src/cad/kernel.py`) <!-- req:cad-patterns-0021 -->

- Mirror: arbitrary plane point/normal, bbox-face planes, legacy <!-- req:cad-patterns-0022 -->
  origin planes unchanged.
- Rectangular: extent → spacing, direction vectors. <!-- req:cad-patterns-0023 -->
- Path: arc-length stations, tangent rotation via `gp_Trsf` <!-- req:cad-patterns-0024 -->
  (rotation about cross(+X, tangent) then translation), fixed =
  translation only.
- Compute/target types recorded; geometry path identical in the <!-- req:cad-patterns-0025 -->
  single-body timeline.

## Server (auto-MCP, `cad.pattern.*`) <!-- req:cad-patterns-0026 -->

- `catalogue`, `resolveMirror`, `resolvePattern` (feature → <!-- req:cad-patterns-0027 -->
  instances + warnings). Feature zod schemas in `cad-input.ts`
  accept the new optional fields; recompute passes them through.

## Panel <!-- req:cad-patterns-0028 -->

Patterns & mirror section in the CAD sidebar: mirror plane/face + <!-- req:cad-patterns-0029 -->
target type, pattern type/spacing-type/counts/spacing-or-extent,
path count + orientation, compute type, instance-count readout,
add mirror / add pattern buttons. EN/CS/SK.

## Preserved contract detail (former plan: cad-patterns.md; disposition: preserved) <!-- req:cad-patterns-0030 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-patterns-0031 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD patterns & mirror depth (parity §4, slice 30) <!-- req:cad-patterns-0032 -->

Contract for the Fusion 360 §4 "Patterns and mirror" boxes. No new <!-- req:cad-patterns-0033 -->
dependencies; the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry
authority and `packages/client/src/lib/cad/patterns.ts` is the pure catalogue /

(auto-MCP) and tests. Stacked on slice 29 (dress-up); merging the tip <!-- req:cad-patterns-0034 -->
lands 26+27+28+29+30. Circular pattern + instance suppression already
landed earlier; this slice completes the rest of the section.

### Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid) <!-- req:cad-patterns-0035 -->

  tracking, geometry identical today, stated honestly). <!-- req:cad-patterns-0036 -->

### Engine (`packages/client/src/lib/cad/patterns.ts`) <!-- req:cad-patterns-0037 -->

  single-body timeline (stated in parity annotations). <!-- req:cad-patterns-0038 -->

### Parity flips (§4) <!-- req:cad-patterns-0039 -->

Mirror about plane/planar face, rectangular two directions + <!-- req:cad-patterns-0040 -->
extent/spacing, pattern on path + orientation, pattern type
selector, compute types, pattern of pattern. Honest partials:
target types share single-body geometry; adjust vs identical differ
in reference semantics, not resulting geometry; path is a polyline
(sketch-curve paths pending); mirror face is a bbox extreme face,
not click-picked.
