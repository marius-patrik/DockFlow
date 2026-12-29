# CAD sketch planes, roles, text and projection — contract (Fusion parity §3, slice 26)

Status: built 2026-12-27 on merged slice 25. Parity 481 → 499/718
(18 boxes flipped). Unit 6/6 new, cad-smoke all ok (345 checks,
 incl. XZ-hosted extrude along +Y with centreline excluded).
No new dependencies, no profile special cases.

## Scope

The §3 remainder that does not need solver work: sketch creation
hosts and lifecycle, entity roles, sketch points, sketch text
(straight, on path, exploded to profile geometry), projecting and
intersecting 3D geometry into a sketch, and DXF/SVG import into
the active sketch. Tangent/smooth/curvature constraints, relax-mode
dragging, dimension depth and 3D sketch mode stay open for the
solver follow-up.

## Model (`packages/client/src/lib/cad-types.ts`, all optional — old saves valid)

- `CadSketchFeature.plane` widens `'XY'` → `'XY' | 'XZ' | 'YZ'`
  (origin-plane host). `planeId` (construction plane) still wins
  when set.
- `host?: CadSketchHost` — where the sketch sits:
  `origin` (plane), `construction` (planeId), `planar-face`
  (`face: 'top' | 'bottom'`, `offset` = face height the panel
  captured from the body bbox), `tangent-cylinder`
  (`centre`, `radius`, `angleDeg` — plane tangent to a vertical
  cylinder at that angle).
- `orientation?: { flipNormal?: boolean; swapAxes?: boolean }` —
  normal flip and horizontal/vertical axis choice, applied to the
  resolved frame in engine and kernel alike.
- `visible?: boolean` (default true), `componentId?: string`
  (owning component instance; absent = root). Multiple named
  sketches per component are ordinary features; renaming is a
  name edit. Redefining the host keeps entities untouched —
  geometry follows the new frame.
- Entity `role?: 'normal' | 'construction' | 'centreline' |
  'reference'` on line/arc/circle. Construction, centreline and
  reference entities are excluded from profile faces/wires in the
  kernel and from closed-profile detection in sketch health;
  centreline entities are the revolve/pattern axis candidates.
- `points?: CadSketchPoint[]` — `{ id, x, y, role:
  'construction' | 'reference' }`.
- `texts?: CadSketchText[]` — `{ id, text, x, y, height, font,
  bold, italic, align, pathEntityIndex? }`. Exploding renders a
  built-in single-stroke vector font (A–Z, 0–9, basic punctuation,
  diacritics folded) to ordinary line entities: bold = offset
  double stroke, italic = shear, align = left/centre/right about
  the anchor. Stated plainly: stroke-font profile geometry for
  extrude/engrave, not a TrueType outline.
- `reference3d?: CadSketchReference3d[]` — included 3D geometry
  (`point` / `line` / `polyline` with 3D points) kept with the
  sketch for projection.

## Engine (`packages/client/src/lib/cad/sketch-planes.ts`, pure)

- `resolveSketchFrame(sketch, constructionFrames?)` → origin,
  xAxis, yAxis, normal for every host + orientation; junk-tolerant
  (unknown host falls back to the origin plane).
- `sketchLifecycle(design, op)` — create on host, rename,
  redefine host, set orientation, toggle visibility, auto-hide
  sketches consumed by a solid feature, list per component.
- `setEntityRole(entities, indexes, role)`, `centrelineAxes`.
- `explodeSketchText(text, path?)` → line entities, straight or
  following a line/arc/circle path entity (glyphs placed by arc
  length, rotated to the path tangent).
- `projectToSketch(frame, items3d)` — orthogonal projection of
  3D points/segments onto the sketch frame, returned as
  reference-role entities + points.
- `intersectMeshWithSketch(frame, positions, indices)` — section
  segments of a triangle mesh with the sketch plane, in sketch
  coordinates (reference role).
- `importCurvesIntoSketch(format, text)` — DXF/SVG via the
  existing `cad/import` parsers, entities ready to append.

## Kernel (`packages/server/src/cad/kernel.py`)

`sketch_frame` resolves origin planes, planar-face and
tangent-cylinder hosts and orientation exactly as the engine;
profile faces/wires skip non-normal entities. Extrude direction
follows the resolved normal (already frame-aware).

## Server (`packages/server/src/cad-sketch.ts`, auto-MCP)

New `cad.sketch.*`: `frame`, `lifecycle`, `roles`, `text`
(explode), `project`, `intersect`, `importCurves`. Bounded zod
inputs; design input schema carries the new optional fields so
panel saves keep them.

## Panel

Sketch sidebar section gains: host picker (XY/XZ/YZ, construction
plane, top/bottom face, tangent cylinder), new-sketch + rename,
visibility toggle, flip/swap orientation, role buttons
(construction/centreline/reference/normal) for all entities,
add point, text field + height + explode (straight / on first
path entity), project origin axes, DXF/SVG file import into the
active sketch. EN/CS/SK `cadSketch.*` strings.
