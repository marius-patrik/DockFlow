# CAD patterns & mirror depth (parity §4, slice 30)

Contract for the Fusion 360 §4 "Patterns and mirror" boxes. No new
dependencies; the OCCT kernel (`packages/server/src/cad/kernel.py`) stays the geometry
authority and `packages/client/src/lib/cad/patterns.ts` is the pure catalogue /
instance-resolution engine shared by panel, server procedures
(auto-MCP) and tests. Stacked on slice 29 (dress-up); merging the tip
lands 26+27+28+29+30. Circular pattern + instance suppression already
landed earlier; this slice completes the rest of the section.

## Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid)

`CadMirrorFeature` gains:

- `planePoint` + `planeNormal`: arbitrary mirror plane (wins over the
  legacy `plane`/`offset` origin plane when both are present).
- `face`: `top | bottom | front | back | left | right` — mirror about
  the body's planar extreme face on that side (kernel bbox face).
- `targetType`: `feature | body | component` (type selector; the
  design has one body, so body/component mirror the whole shape and
  feature mirrors the shape as built — recorded for reference
  tracking, geometry identical today, stated honestly).

`CadPatternFeature` gains:

- `patternType: 'path'` joins `rectangular | circular`.
- `spacingType`: `spacing | extent` — rectangular `extent` is the
  total span per direction (spacing = extent / (count − 1)); path
  extent is the total arc length covered.
- `directions`: `[dir1, dir2]` unit-ish vectors for the two
  rectangular directions (default +X / +Y; third count still +Z).
- `path`: polyline points for path pattern; `count` instances placed
  by arc length, `spacing` (scalar in `pathSpacing`) or extent.
- `orientation`: `tangent | fixed` for path instances — tangent
  rotates each copy so +X follows the path direction at its station
  (rotation about the axis perpendicular to +X and the tangent);
  fixed keeps the original orientation.
- `targetType` + `computeType`: `optimised | identical | adjust`.
  Identical/optimised transform copies of the shape as built; adjust
  re-derives each instance from the current shape at recompute (same
  geometry in a single-body timeline, different reference semantics —
  the engine readout states which). Nested patterns (pattern of
  pattern) compose through the timeline; the engine's
  `composeInstances` multiplies instance transforms for readouts.

## Engine (`packages/client/src/lib/cad/patterns.ts`)

- `patternCatalogue()`: pattern types, spacing types, orientations,
  target/compute types, mirror faces as data for panel/MCP.
- `resolveMirror(feature)`: effective plane point/normal (normalised),
  source (`arbitrary | face | origin`), warnings (zero normal,
  face + arbitrary both set).
- `resolvePattern(feature)`: instance list
  `{ index, translation, rotationAxis?, rotationAngleDeg, suppressed }`
  for rectangular (spacing/extent, directions), circular and path
  (arc-length stations, tangent rotation), totals + warnings
  (counts clamped 1..100/dir, path needs ≥2 points, extent with
  count 1). Junk-tolerant, never throws.
- `composeInstances(outer, inner)`: nested-pattern instance product.
- `pathStations(path, count, spacingType, spacing)`: arc-length
  sampling shared with tests.

## Kernel (`packages/server/src/cad/kernel.py`)

- Mirror: arbitrary plane point/normal, bbox-face planes, legacy
  origin planes unchanged.
- Rectangular: extent → spacing, direction vectors.
- Path: arc-length stations, tangent rotation via `gp_Trsf`
  (rotation about cross(+X, tangent) then translation), fixed =
  translation only.
- Compute/target types recorded; geometry path identical in the
  single-body timeline (stated in parity annotations).

## Server (auto-MCP, `cad.pattern.*`)

- `catalogue`, `resolveMirror`, `resolvePattern` (feature →
  instances + warnings). Feature zod schemas in `cad-input.ts`
  accept the new optional fields; recompute passes them through.

## Panel

Patterns & mirror section in the CAD sidebar: mirror plane/face +
target type, pattern type/spacing-type/counts/spacing-or-extent,
path count + orientation, compute type, instance-count readout,
add mirror / add pattern buttons. EN/CS/SK.

## Parity flips (§4)

Mirror about plane/planar face, rectangular two directions +
extent/spacing, pattern on path + orientation, pattern type
selector, compute types, pattern of pattern. Honest partials:
target types share single-body geometry; adjust vs identical differ
in reference semantics, not resulting geometry; path is a polyline
(sketch-curve paths pending); mirror face is a bbox extreme face,
not click-picked.
