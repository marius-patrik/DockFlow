# Blender Grease Pencil — slice 32 (§14)

Contract for the Grease Pencil 2D core. Compound parity boxes in
`docs/parity/blender.md` §14 stay unchecked until every clause is
verified end-to-end (standing convention, slices 28–31); §14 lines
are annotated with what this slice lands.

## Model (`document.greasePencils`, optional, old scenes valid)

- Data-block: id, name, active layer/material, draw settings
  (placement view/cursor/surface/origin, depth order, align to view,
  caps, auto-merge, material pinning, interpolation toggle),
  onion-skinning settings, layers, materials, modifiers, effects.
- Layer: hide, lock, opacity, blend mode, mask layers (+invert),
  parent object/bone, view-layer use, onion toggle, keyframes
  (frame, type keyframe/breakdown/extreme/jitter/moving-hold,
  blank flag, strokes).
- Stroke: material id, cyclic, start/end caps, selected, points
  (position, radius, opacity, rotation, UV, vertex colour, weight).
- Material: stroke colour/style (solid/texture/dots/dashes),
  fill colour/style (solid/gradient/texture/hatch), holdout,
  self-overlap, show stroke/fill.
- Modifier: type (24 catalogue types), mute, layer scope, params.
- Effect (shader FX): type (blur/flip/glow/pixelate/rim/shadow/
  swirl/wave), mute, params.

## Engine (`src/lib/blender/grease-pencil.ts`, pure, shared)

- `normalizeGreasePencils(document)`: junk repair, unique ids,
  sorted/deduped keyframes, clamped values.
- Presets: blank, stroke, monkey, scene line art (object bounds
  projected to strokes).
- Brush catalogue: pencil, pen, ink, marker, airbrush, chalk,
  fill, eraser point/stroke/soft with radius/strength/hardness/
  aspect/angle/jitter/stabilizer/pressure-curve defaults.
- Drawing: stroke capture with stabilizer smoothing, seeded
  jitter, pressure radius/opacity, placement offset, auto-merge
  endpoints, fill closes the stroke; eraser point/stroke/soft.
- Sculpt strokes: smooth, thickness, strength, grab, push, twist,
  pinch, randomize, clone with radius falloff. Vertex paint and
  weight paint write per-point colour/weight.
- Keyframes: insert (copy/blank/breakdown), delete, duplicate,
  hold evaluation, stroke interpolation between keys when point
  counts match, onion-skin ghosts before/after with colours.
- Modifiers evaluated over strokes: array, build, colour, dash,
  envelope, hook, lattice, length, line art, mirror, multiply,
  noise, offset, opacity, outline, simplify, smooth, subdivision,
  texture mapping, thickness, time offset, tint, weight angle,
  weight proximity. Effects evaluated as ordered descriptors;
  flip transforms points.
- Convert: strokes → curve/mesh vertex+edge summary, SVG
  import (path/polyline/polygon) and export.

## Procedures (auto-MCP)

`blender.greasePencils`, `blender.greasePencilEvaluate`
(strokes + onion ghosts + effects at a frame),
`blender.greasePencilOperator`.

## Panel

Grease Pencil sidebar section: add preset, draw pad (pointer
capture → server stroke), brush picker + radius/strength,
layers, materials, keyframe insert/duplicate/blank, frame scrub,
onion toggle, modifiers/effects add, SVG export readout.
Edits run server-side; readout echoes the same engine.

Honest partials: viewport does not yet render evaluated strokes
live (panel/server readout + draw pad echo, as physics/animation
slices); fill leakage/threshold raster fill, texture brushes,
geometry-nodes/compositor integration and PDF export stay open.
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
