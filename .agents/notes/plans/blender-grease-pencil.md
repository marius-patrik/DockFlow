# Plan + contract: Grease Pencil 2D core (slice 36, parity §14)

Status: implemented 2026-12-28 (branch `agent/annie-3d-36-grease-pencil`,
off `dev`). Compound §14 boxes stay unchecked until every clause
verifies; this slice annotates its scope inline in
`docs/parity/blender.md`.

## Goal

Grease Pencil objects as first-class scene objects: layered,
keyframed 2D strokes in 3D space with draw/fill/edit operators,
materials, onion skinning and stroke interpolation — evaluated
server-side from the scene document, echoed in the viewport with
the same pure engine. No new dependencies; pure TypeScript in
`src/lib/blender/grease-pencil.ts`, shared by server (authoritative)
and client panel/viewport echo, like particles/geometry nodes.

## Data model (scene document)

- Object kind `greasePencil`; data-block on the object
  (`object.greasePencil`), mirroring curve/surface/metaball.
- Data: `{ layers, materials, activeLayerId, activeMaterialId,
  onion, drawSettings, clipboard? }`.
- Layer: `{ id, name, hide, lock, opacity, blendMode, maskLayerIds,
  invertMask, parentObjectId, parentBone, useInViewLayer,
  lineChange, onionSkin, frames }` — frames sorted by frame number.
- Frame (keyframe): `{ frame, type: keyframe|breakdown|extreme|
  jitter|movingHold, strokes }`. A blank keyframe has no strokes.
- Stroke: `{ id, materialId, cyclic, caps: round|flat, fill,
  depthOrder, points }`; point `{ co, radius, opacity, rotation,
  uv, pressure, select }`.
- Material: stroke `{ show, colour, style: solid|texture|dots|
  dashes, textureId? }`, fill `{ show, colour, style: solid|
  gradient|texture|hatch, gradient?, hatchAngle, hatchSpacing }`,
  `holdout`, `selfOverlap`.
- Draw settings: placement `view|cursor|surface|origin`, depth
  order, align-to-view, add-caps, auto-merge distance, material
  pinning. Onion: before/after counts, colours, opacity, ghost
  keyframe types.

## Operators (server, auto-MCP via `blender.greasePencil*`)

`greasePencilAdd` (blank/stroke/monkey presets; scene line art is a
stated status — the Line Art modifier is slice 37), `greasePencilDraw`
(brush dab interpolation: spacing from radius, stabilizer smoothing,
seeded jitter, pressure curve, aspect/angle; eraser point/stroke/
soft; fill flood over a stroke-enclosed region with threshold gap
closing, extend, dilate/erode, invert, leakage report),
`greasePencilEdit` (select points/strokes, transform, extrude,
subdivide, dissolve, separate into a new object, copy/paste,
simplify adaptive, point radius/opacity/rotation/UV, cyclic/caps),
`greasePencilLayer` (add/remove/reorder/hide/lock/opacity/blend/
mask/parent/view-layer/line-change/onion per layer),
`greasePencilMaterial` (add/update/remove stroke+fill styles),
`greasePencilKeyframe` (insert/delete/blank/duplicate/breakdown,
multiframe transform with falloff over selected keys),
`greasePencilConvert` (stroke→curve object, stroke→mesh ribbons,
curve/mesh→grease pencil), `greasePencilEvaluate` (frame evaluation:
keyframe interpolation by arc-length point-count resampling, layer
visibility/blend/opacity/mask, onion-skin ghost selection, ribbon
mesh for viewport + glTF fallback).

Brushes: pencil, pen, ink, marker, airbrush, chalk, fill, eraser
(point/stroke/soft) with radius/strength/hardness/aspect/angle/
jitter/stabilizer/pressure-curve parameters per brush.

## Evaluation contract

- Deterministic: seeded jitter (same hash family as particles);
  same document + frame = same strokes on server, viewport, export.
- Interpolation: between the surrounding keyframes of a layer,
  strokes pair by index; each pair resamples both polylines to a
  common point count by arc length and lerps position/radius/
  opacity/rotation/UV. Unpaired strokes fade by opacity.
- Onion skinning selects up to N keyframes before/after the
  evaluated frame per onion-enabled layer, filtered by ghost type,
  tinted before/after colours with distance-falloff opacity.
- Mask layers: a layer's strokes are suppressed where they fall
  inside a mask layer's closed strokes (inverted when set).
- Viewport echo + glTF: strokes evaluate to ribbon triangle strips
  (width = point radius, round/flat caps, fill strokes fan-filled);
  glTF carries them as ordinary meshes with material colour — the
  stated fallback, since glTF has no grease-pencil primitive.

## Deferred (slice 37, stated in parity doc)

Sculpt/weight/vertex stroke modes, modifiers, shader FX, Line Art
modifier + scene line-art add, SVG/PDF export, 2D animation
workspace, geometry-nodes/compositor integration.
