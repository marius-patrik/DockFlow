# KiCad 3D viewer models & presentation (slice 41, parity §6) <!-- req:kicad-view3d-models-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §6. <!-- req:kicad-view3d-models-0002 -->

## Model space <!-- req:kicad-view3d-models-0003 -->

One evaluated form: `ModelMesh` (`plugins/pcb/functions/model-mesh.ts`) — <!-- req:kicad-view3d-models-0004 -->
triangulated faces, vertices in mm, right-handed z-up model space
(x right, y back, z up), optional `#rrggbb` colour and opacity.
Parsers normalise into it; the scene compiler places meshes; canvas,
collision bounds, glTF/VRML/STEP export all consume the placed scene.

Placement (top side): world xy = footprint xy + R(angle) · (x, −y) <!-- req:kicad-view3d-models-0005 -->
(board y is down), z = model z. Bottom side mirrors z below the board
(`z' = −thickness − z`). Per-reference offset/rotation/scale from the
existing `View3dOptions.models` apply before placement; explode lifts
along z like component boxes.

## Parsers (server-side, pure libs, no new dependency) <!-- req:kicad-view3d-models-0006 -->

- `parseStepModel` (`step-model.ts`): ISO 10303-21 AP203/AP214 subset — <!-- req:kicad-view3d-models-0007 -->
  `CARTESIAN_POINT`, `POLY_LOOP` and `EDGE_LOOP`/`ORIENTED_EDGE`/
  `EDGE_CURVE`/`VERTEX_POINT` face bounds, `FACE`/`ADVANCED_FACE`,
  `CLOSED_SHELL`/`OPEN_SHELL` grouping, `COLOUR_RGB` via styled items
  (best effort), SI/conversion units (mm/cm/m/inch). Curved-surface
  faces without a polygonal bound are reported in `diagnostics`, never
  silently dropped. Missing header / no faces → diagnostic + empty
  mesh list (placeholder retained by the scene), not a throw, so one
  corrupt model cannot blank the board.
- `parseVrmlModel` (`vrml-model.ts`): VRML97 — `Transform` <!-- req:kicad-view3d-models-0008 -->
  (translation/rotation/scale, nested), `Shape` + `Material`
  (diffuseColor, transparency), `IndexedFaceSet`, `Box`, `Sphere`,
  `Cylinder`, `Cone` (tessellated). KiCad `.wrl` convention is
  millimetres, y-up; converted to model space. `unit: 'm'` opts into
  metres. Unknown nodes are skipped with a diagnostic count.

## Scene + presentation <!-- req:kicad-view3d-models-0009 -->

`View3dOptions` gains `modelMeshes` (per reference), `enclosure` <!-- req:kicad-view3d-models-0010 -->
(meshes + opacity + offset), and paste boxes are emitted from
`F.Paste`/`B.Paste` pads (`showPaste`, previously accepted but unused).
A footprint with a parsed model renders as kind `model` (mesh) instead
of the estimated box; missing/corrupt models keep the placeholder box
and surface diagnostics.

`View3dPresentation` (normalised by `normalizePresentation`, persisted <!-- req:kicad-view3d-models-0011 -->
per account in the panel): render mode `fast` | `quality`, light
azimuth/elevation/intensity, ambient, shadows, reflections, background
colour or vertical gradient, axes, bounding boxes. `quality` is
high-quality shaded rendering with soft shadow + ambient-occlusion
approximation and specular highlights — named as such in the UI; it is
not a raytracer and the parity box stays annotated, not flipped, on
that clause.

Canvas: pan (shift/right-drag or pan toggle), axes + bounding-box <!-- req:kicad-view3d-models-0012 -->
overlays, board-flip animation, click-measure (two clicks → distance),
configurable PNG resolution (offscreen render at chosen width),
cross-probe click → footprint + schematic symbol selection via the
panel callback.

## Server procedures (`kicad.view3d.*`, auto-MCP) <!-- req:kicad-view3d-models-0013 -->

- `model` — parse STEP/VRML text → meshes + diagnostics. <!-- req:kicad-view3d-models-0014 -->
- `resolveModel` — footprint model path + search paths + path <!-- req:kicad-view3d-models-0015 -->
  variables (`${KICAD9_3DMODEL_DIR}`, `${KIPRJMOD}`, caller vars)
  resolved inside the workspace through the shared workspace-path
  guard; first existing candidate parsed; missing → diagnostic.
- `exportStep` — board STEP (AP214 faceted) with/without components, <!-- req:kicad-view3d-models-0016 -->
  reference filter (include/exclude), parsed model meshes included
  when supplied. Re-parsing the export with `parseStepModel` is the
  round-trip test.
- `enclosure` — parse an enclosure model (STEP/VRML) → meshes for the <!-- req:kicad-view3d-models-0017 -->
  transparent overlay.
- `presentation` — normalise/validate presentation settings. <!-- req:kicad-view3d-models-0018 -->

## Verification <!-- req:kicad-view3d-models-0019 -->

Unit tests `.dev/tests/unit/kicad-view3d.test.ts`; smoke checks in `.dev/scripts/kicad-smoke.ts`. <!-- req:kicad-view3d-models-0020 -->

## Preserved contract detail (former plan: kicad-view3d-models.md; disposition: preserved) <!-- req:kicad-view3d-models-0021 -->

Contract detail from the former plan that the rows above do not carry <!-- req:kicad-view3d-models-0022 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### KiCad 3D viewer models & presentation (PCB slice 41, parity §6) <!-- req:kicad-view3d-models-0023 -->

Contract for the §6 remainder. Slice 11 shipped the box scene <!-- req:kicad-view3d-models-0024 -->
(`plugins/pcb/functions/view3d.ts`), orbit canvas, collisions, glTF/VRML export.
This slice adds real footprint models and presentation controls.

- Curved STEP surfaces (cylinders, B-splines) tessellate only where a <!-- req:kicad-view3d-models-0025 -->
  polygonal bound exists; full OCCT tessellation is the CAD stack's
  job, not duplicated here.
- `quality` mode approximates raytraced look (shadows/AO/specular); <!-- req:kicad-view3d-models-0026 -->
  no path tracing.
- Model library content bundle remains §11; resolution covers paths <!-- req:kicad-view3d-models-0027 -->
  present in the workspace.
