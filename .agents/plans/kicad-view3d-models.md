# KiCad 3D viewer models & presentation (PCB slice 41, parity §6)

Contract for the §6 remainder. Slice 11 shipped the box scene
(`packages/client/src/lib/kicad/view3d.ts`), orbit canvas, collisions, glTF/VRML export.
This slice adds real footprint models and presentation controls.

## Model space

One evaluated form: `ModelMesh` (`packages/client/src/lib/kicad/model-mesh.ts`) —
triangulated faces, vertices in mm, right-handed z-up model space
(x right, y back, z up), optional `#rrggbb` colour and opacity.
Parsers normalise into it; the scene compiler places meshes; canvas,
collision bounds, glTF/VRML/STEP export all consume the placed scene.

Placement (top side): world xy = footprint xy + R(angle) · (x, −y)
(board y is down), z = model z. Bottom side mirrors z below the board
(`z' = −thickness − z`). Per-reference offset/rotation/scale from the
existing `View3dOptions.models` apply before placement; explode lifts
along z like component boxes.

## Parsers (server-side, pure libs, no new dependency)

- `parseStepModel` (`step-model.ts`): ISO 10303-21 AP203/AP214 subset —
  `CARTESIAN_POINT`, `POLY_LOOP` and `EDGE_LOOP`/`ORIENTED_EDGE`/
  `EDGE_CURVE`/`VERTEX_POINT` face bounds, `FACE`/`ADVANCED_FACE`,
  `CLOSED_SHELL`/`OPEN_SHELL` grouping, `COLOUR_RGB` via styled items
  (best effort), SI/conversion units (mm/cm/m/inch). Curved-surface
  faces without a polygonal bound are reported in `diagnostics`, never
  silently dropped. Missing header / no faces → diagnostic + empty
  mesh list (placeholder retained by the scene), not a throw, so one
  corrupt model cannot blank the board.
- `parseVrmlModel` (`vrml-model.ts`): VRML97 — `Transform`
  (translation/rotation/scale, nested), `Shape` + `Material`
  (diffuseColor, transparency), `IndexedFaceSet`, `Box`, `Sphere`,
  `Cylinder`, `Cone` (tessellated). KiCad `.wrl` convention is
  millimetres, y-up; converted to model space. `unit: 'm'` opts into
  metres. Unknown nodes are skipped with a diagnostic count.

## Scene + presentation

`View3dOptions` gains `modelMeshes` (per reference), `enclosure`
(meshes + opacity + offset), and paste boxes are emitted from
`F.Paste`/`B.Paste` pads (`showPaste`, previously accepted but unused).
A footprint with a parsed model renders as kind `model` (mesh) instead
of the estimated box; missing/corrupt models keep the placeholder box
and surface diagnostics.

`View3dPresentation` (normalised by `normalizePresentation`, persisted
per account in the panel): render mode `fast` | `quality`, light
azimuth/elevation/intensity, ambient, shadows, reflections, background
colour or vertical gradient, axes, bounding boxes. `quality` is
high-quality shaded rendering with soft shadow + ambient-occlusion
approximation and specular highlights — named as such in the UI; it is
not a raytracer and the parity box stays annotated, not flipped, on
that clause.

Canvas: pan (shift/right-drag or pan toggle), axes + bounding-box
overlays, board-flip animation, click-measure (two clicks → distance),
configurable PNG resolution (offscreen render at chosen width),
cross-probe click → footprint + schematic symbol selection via the
panel callback.

## Server procedures (`kicad.view3d.*`, auto-MCP)

- `model` — parse STEP/VRML text → meshes + diagnostics.
- `resolveModel` — footprint model path + search paths + path
  variables (`${KICAD9_3DMODEL_DIR}`, `${KIPRJMOD}`, caller vars)
  resolved inside the workspace through the shared workspace-path
  guard; first existing candidate parsed; missing → diagnostic.
- `exportStep` — board STEP (AP214 faceted) with/without components,
  reference filter (include/exclude), parsed model meshes included
  when supplied. Re-parsing the export with `parseStepModel` is the
  round-trip test.
- `enclosure` — parse an enclosure model (STEP/VRML) → meshes for the
  transparent overlay.
- `presentation` — normalise/validate presentation settings.

## Honest status

- Curved STEP surfaces (cylinders, B-splines) tessellate only where a
  polygonal bound exists; full OCCT tessellation is the CAD stack's
  job, not duplicated here.
- `quality` mode approximates raytraced look (shadows/AO/specular);
  no path tracing.
- Model library content bundle remains §11; resolution covers paths
  present in the workspace.
