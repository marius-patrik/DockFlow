# Blender Grease Pencil — slice 32 (§14)

Contract for the Grease Pencil 2D core. Compound parity boxes in
`.agents/requirements/blender.md` §14 stay unchecked until every clause is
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

## Engine (`packages/client/src/lib/blender/grease-pencil.ts`, pure, shared)

- `normalizeGreasePencils(document)`: junk repair, unique ids,
  sorted/deduped keyframes, clamped values.
- Presets: blank, stroke, monkey, scene line art (object bounds
  projected to strokes).
- Brush catalogue: pencil, pen, ink, marker, airbrush, chalk,
  fill, texture, textureFill, eraser point/stroke/soft with radius/strength/hardness/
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

Raster fill (leakage/threshold) and texture brushes landed after
slice 32 (issue #1609): `fillRegion` flood operator and
texture/textureFill brushes, contract in
`.agents/requirements/blender-grease-pencil.md`.

Honest partials: viewport does not yet render evaluated strokes
live (panel/server readout + draw pad echo, as physics/animation
slices); geometry-nodes/compositor integration and PDF export stay
open.
