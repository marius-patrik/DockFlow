# CAD surface depth (Fusion parity §5, slice 32) <!-- req:cad-surface-depth-0001 -->

Preserved contract detail (former plan: cad-surface-depth.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:cad-surface-depth-0002 -->

Contract for closing the §5 surface-modelling remainder. Existing <!-- req:cad-surface-depth-0003 -->
surface features (extrude/revolve/loft/patch/offset/stitch/unstitch/
reverse-normal/thicken) stay; this slice adds the missing operations
as first-class timeline features plus a pure analysis engine.

## Features (all optional fields, old designs parse unchanged) <!-- req:cad-surface-depth-0004 -->

- `surfaceSweep`: open/closed profile sketch swept along a 3D path <!-- req:cad-surface-depth-0005 -->
  (sheet, not solid); optional guide rails scale the profile between
  path start/end (`railScale` per rail point count).
- `patch` gains `edgeCondition` (`free|tangent|curvature`) and <!-- req:cad-surface-depth-0006 -->
  `guidePoints` (internal points the patch must pass through; kernel
  lofts boundary → guide section → boundary, a domed patch).
- `ruledSurface`: loft between two section sketches with <!-- req:cad-surface-depth-0007 -->
  `directionType` (`normal|tangent|sweep`) recorded; kernel ruled
  loft, direction shifts the second section.
- `trimSurface`: trim sheet by origin plane, `keep` <!-- req:cad-surface-depth-0008 -->
  (`positive|negative|both`).
- `extendSurface`: extend sheet boundary by `distance`, <!-- req:cad-surface-depth-0009 -->
  `extensionType` (`natural|linear`); kernel scales planar sheets
  about their centroid, offsets others.
- `surfaceFillet` / `surfaceChamfer`: dress the shared edges of a <!-- req:cad-surface-depth-0010 -->
  stitched sheet body (radius / distance).
- `splitSurface`: split sheet by origin plane keeping both sides. <!-- req:cad-surface-depth-0011 -->

## Engine (`packages/client/src/lib/cad/surface.ts`, pure, junk-tolerant) <!-- req:cad-surface-depth-0012 -->

Catalogue of operations/conditions/direction/extension types; <!-- req:cad-surface-depth-0013 -->
resolvers validating each feature (warnings, never throws);
continuity analysis (G0/G1/G2 from edge angle + curvature delta);
zebra/curvature-comb stripe plan; project curve to plane and wrap
curve onto cylinder (arc-length preserving); silhouette split-line
points for a pull direction; surface-body browser inventory
(visibility/appearance per body).

## Server / panel <!-- req:cad-surface-depth-0014 -->

`cad.surface.*` procedures (catalogue, resolve, continuity, zebra, <!-- req:cad-surface-depth-0015 -->
project, wrap, silhouette, browser) — auto-MCP. Panel: Surface
section with operation picker, parameters, add-feature, analysis
readouts. EN/CS/SK `cadSurface.*`.

## Honest partials <!-- req:cad-surface-depth-0016 -->

Untrim (needs stored pre-trim boundary), boundary fill beyond <!-- req:cad-surface-depth-0017 -->
stitch-to-solid, and true tangent/curvature-constrained patch
solving stay annotated open; guide-point patch is a loft through
the guide section. No new dependencies, no profile special cases.
