# CAD surface depth (Fusion parity §5, slice 32)

Contract for closing the §5 surface-modelling remainder. Existing
surface features (extrude/revolve/loft/patch/offset/stitch/unstitch/
reverse-normal/thicken) stay; this slice adds the missing operations
as first-class timeline features plus a pure analysis engine.

## Features (all optional fields, old designs parse unchanged)

- `surfaceSweep`: open/closed profile sketch swept along a 3D path
  (sheet, not solid); optional guide rails scale the profile between
  path start/end (`railScale` per rail point count).
- `patch` gains `edgeCondition` (`free|tangent|curvature`) and
  `guidePoints` (internal points the patch must pass through; kernel
  lofts boundary → guide section → boundary, a domed patch).
- `ruledSurface`: loft between two section sketches with
  `directionType` (`normal|tangent|sweep`) recorded; kernel ruled
  loft, direction shifts the second section.
- `trimSurface`: trim sheet by origin plane, `keep`
  (`positive|negative|both`).
- `extendSurface`: extend sheet boundary by `distance`,
  `extensionType` (`natural|linear`); kernel scales planar sheets
  about their centroid, offsets others.
- `surfaceFillet` / `surfaceChamfer`: dress the shared edges of a
  stitched sheet body (radius / distance).
- `splitSurface`: split sheet by origin plane keeping both sides.

## Engine (`packages/client/src/lib/cad/surface.ts`, pure, junk-tolerant)

Catalogue of operations/conditions/direction/extension types;
resolvers validating each feature (warnings, never throws);
continuity analysis (G0/G1/G2 from edge angle + curvature delta);
zebra/curvature-comb stripe plan; project curve to plane and wrap
curve onto cylinder (arc-length preserving); silhouette split-line
points for a pull direction; surface-body browser inventory
(visibility/appearance per body).

## Server / panel

`cad.surface.*` procedures (catalogue, resolve, continuity, zebra,
project, wrap, silhouette, browser) — auto-MCP. Panel: Surface
section with operation picker, parameters, add-feature, analysis
readouts. EN/CS/SK `cadSurface.*`.

## Honest partials

Untrim (needs stored pre-trim boundary), boundary fill beyond
stitch-to-solid, and true tangent/curvature-constrained patch
solving stay annotated open; guide-point patch is a loft through
the guide section. No new dependencies, no profile special cases.
