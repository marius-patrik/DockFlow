# CAD sketch geometry — contract (Fusion parity §3, slice 25) <!-- req:cad-sketch-geometry-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:cad-sketch-geometry-0002 -->

## Scope <!-- req:cad-sketch-geometry-0003 -->

§3 geometry creation + editing + sketch health, over the existing <!-- req:cad-sketch-geometry-0004 -->
entity model (`line`/`arc`/`circle`, mm). Builders and transforms
are pure functions shared by panel, server and agents; results are
ordinary sketch entities the solver/kernel already consume.

- **Builders**: line chain; rectangle corner / centre / 3-point <!-- req:cad-sketch-geometry-0005 -->
  angled; circle centre-diameter / 2-point / 3-point; arc 3-point /
  centre-point / tangent; ellipse + elliptical arc (quadrant arcs);
  polygon circumscribed / inscribed / edge-defined; slot
  centre-to-centre / overall / centre-point / 3-point arc; spline
  control-point (Bézier) and fit-point (Catmull-Rom), sampled to
  line segments at a stated resolution; conic with rho control,
  sampled likewise; construction/centreline flags carried as
  builder metadata for the panel to apply.
- **Editing**: mirror about a line; circular + rectangular pattern; <!-- req:cad-sketch-geometry-0006 -->
  offset lines/circles/arcs (distance, flip); trim/extend/break a
  line at a parameter or intersection; fillet + chamfer a corner
  between two lines (radius / distances, trim); scale (factor or
  reference-dimension ratio); move/copy (translate, rotate,
  point-to-point).
- **Health**: closed-profile detection with signed area, open <!-- req:cad-sketch-geometry-0007 -->
  profiles, nested profiles (islands/holes), self-intersection
  with location, open ends, tiny entities, duplicate geometry.
- **Snaps**: endpoint, midpoint, centre, intersection, grid and <!-- req:cad-sketch-geometry-0008 -->
  angle-increment candidates ranked by distance.

Status-only, stated plainly: text in sketch / text on path / <!-- req:cad-sketch-geometry-0009 -->
explode (font-outline dependency decision), project/intersect
geometry from bodies (kernel section work), 3D sketch mode,
tangent/smooth/curvature constraints (solver follow-up),
relax-mode dragging. Ellipse/spline/conic are sampled
approximations at explicit resolution, never claimed exact.

## Engine (`packages/client/src/lib/cad/sketch-geometry.ts`, pure) <!-- req:cad-sketch-geometry-0010 -->

Builders return `CadSketchEntity[]`; transforms take entities + <!-- req:cad-sketch-geometry-0011 -->
parameters and return new entities (inputs never mutated);
`sketchHealth(entities)` returns profiles + diagnostics;
`snapCandidates(entities, point, options)` ranks snap points.

## Server (`packages/server/src/cad-sketch.ts`, auto-MCP) <!-- req:cad-sketch-geometry-0012 -->

`cad.sketch.*`: `catalogue`, `build` (builder kind + points → <!-- req:cad-sketch-geometry-0013 -->
entities), `transform` (op + entities → entities), `health`,
`snap`. Bounded zod inputs; entity input shared with cad-input.

## Panel <!-- req:cad-sketch-geometry-0014 -->

**Sketch** sidebar section: builder buttons (rectangle modes, <!-- req:cad-sketch-geometry-0015 -->
circle modes, polygon, slot, ellipse, spline) append to the
active sketch through the existing solve path, transform buttons
(mirror/pattern/offset/scale) act on all entities, health readout
(profiles, open ends, duplicates, self-intersections).
EN/CS/SK `cadSketch.*` strings.

No new dependencies, no profile special cases. <!-- req:cad-sketch-geometry-0016 -->
