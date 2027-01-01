# Blender Grease Pencil — contract (parity §14, slice 32) <!-- req:blender-grease-pencil-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:blender-grease-pencil-0002 -->
parity state and open clauses live in the owning requirements
checklist [`blender.md`](blender.md) §14. Compound parity boxes stay
unchecked until every clause is verified end-to-end; §14 lines are
annotated with what this slice lands. No new dependencies, no
profile special cases.

## Model (`document.greasePencils`, optional, old scenes valid) <!-- req:blender-grease-pencil-0003 -->

- Data-block: id, name, active layer/material, draw settings <!-- req:blender-grease-pencil-0004 -->
  (placement view/cursor/surface/origin, depth order, align to view,
  caps, auto-merge, material pinning, interpolation toggle),
  onion-skinning settings, layers, materials, modifiers, effects.
- Layer: hide, lock, opacity, blend mode, mask layers (+invert), <!-- req:blender-grease-pencil-0005 -->
  parent object/bone, view-layer use, onion toggle, keyframes
  (frame, type keyframe/breakdown/extreme/jitter/moving-hold,
  blank flag, strokes).
- Stroke: material id, cyclic, start/end caps, selected, points <!-- req:blender-grease-pencil-0006 -->
  (position, radius, opacity, rotation, UV, vertex colour, weight),
  optional texture-brush placement (pattern checker/dots/stripes/
  noise, placement stroke arc-length or world XY, scale, rotation,
  offset, opacity, strength) persisted on the stroke.
- Material: stroke colour/style (solid/texture/dots/dashes), <!-- req:blender-grease-pencil-0007 -->
  fill colour/style (solid/gradient/texture/hatch), holdout,
  self-overlap, show stroke/fill.
- Modifier: type (24 catalogue types), mute, layer scope, params. <!-- req:blender-grease-pencil-0008 -->
- Effect (shader FX): type (blur/flip/glow/pixelate/rim/shadow/ <!-- req:blender-grease-pencil-0009 -->
  swirl/wave), mute, params.

## Engine (`packages/client/src/lib/blender/grease-pencil.ts`, pure, shared) <!-- req:blender-grease-pencil-0010 -->

- `normalizeGreasePencils(document)`: junk repair, unique ids, <!-- req:blender-grease-pencil-0011 -->
  sorted/deduped keyframes, clamped values.
- Presets: blank, stroke, monkey, scene line art (object bounds <!-- req:blender-grease-pencil-0012 -->
  projected to strokes).
- Brush catalogue: pencil, pen, ink, marker, airbrush, chalk, <!-- req:blender-grease-pencil-0013 -->
  fill, texture, textureFill, eraser point/stroke/soft with
  radius/strength/hardness/aspect/angle/jitter/stabilizer/
  pressure-curve defaults; texture brushes carry pattern,
  placement, scale, opacity and strength defaults.
- Drawing: stroke capture with stabilizer smoothing, seeded <!-- req:blender-grease-pencil-0014 -->
  jitter, pressure radius/opacity, placement offset, auto-merge
  endpoints, fill closes the stroke; eraser point/stroke/soft.
  Texture strokes store placed UVs and evaluate with the pattern
  applied to point opacity (strength blends, opacity caps; stored
  base opacity unchanged, re-evaluation stable). Raster fill
  (`fillRegion` operator, `floodFillGreasePencilRegion`): flood
  over the stroke-enclosed region with threshold barrier dilation,
  leakage-fix gap bridging, extend, dilate/erode, invert,
  transparent-area and unoccluded layer handling; a flood reaching
  the bounds fails honestly as leaked and adds no stroke.
- Sculpt strokes: smooth, thickness, strength, grab, push, twist, <!-- req:blender-grease-pencil-0015 -->
  pinch, randomize, clone with radius falloff. Vertex paint and
  weight paint write per-point colour/weight.
- Keyframes: insert (copy/blank/breakdown), delete, duplicate, <!-- req:blender-grease-pencil-0016 -->
  hold evaluation, stroke interpolation between keys when point
  counts match, onion-skin ghosts before/after with colours.
- Modifiers evaluated over strokes: array, build, colour, dash, <!-- req:blender-grease-pencil-0017 -->
  envelope, hook, lattice, length, line art, mirror, multiply,
  noise, offset, opacity, outline, simplify, smooth, subdivision,
  texture mapping, thickness, time offset, tint, weight angle,
  weight proximity. Effects evaluated as ordered descriptors;
  flip transforms points.
- Convert: strokes → curve/mesh vertex+edge summary, SVG <!-- req:blender-grease-pencil-0018 -->
  import (path/polyline/polygon) and export.

## Procedures (auto-MCP) <!-- req:blender-grease-pencil-0019 -->

`blender.greasePencils`, `blender.greasePencilEvaluate` <!-- req:blender-grease-pencil-0020 -->
(strokes + onion ghosts + effects at a frame),
`blender.greasePencilOperator`. Edits run server-side; readout
echoes the same engine.

## Panel <!-- req:blender-grease-pencil-0021 -->

Grease Pencil sidebar section: add preset, draw pad (pointer <!-- req:blender-grease-pencil-0022 -->
capture → server stroke), brush picker + radius/strength, texture
pattern/scale/opacity controls for texture brushes, fill
threshold/leakage controls with fill-at-centre, layers, materials,
keyframe insert/duplicate/blank, frame scrub, onion toggle,
modifiers/effects add, SVG export readout.

## Preserved contract detail (former plan: blender-grease-pencil.md; disposition: preserved) <!-- req:blender-grease-pencil-0023 -->

Contract detail from the former plan that the rows above do not carry <!-- req:blender-grease-pencil-0024 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Blender Grease Pencil — slice 32 (§14) <!-- req:blender-grease-pencil-0025 -->

Contract for the Grease Pencil 2D core. Compound parity boxes in <!-- req:blender-grease-pencil-0026 -->
`.agents/requirements/blender.md` §14 stay unchecked until every clause is
verified end-to-end (standing convention, slices 28–31); §14 lines
are annotated with what this slice lands.

  fill, texture, textureFill, eraser point/stroke/soft with radius/strength/hardness/ <!-- req:blender-grease-pencil-0027 -->

`blender.greasePencilOperator`. <!-- req:blender-grease-pencil-0028 -->

Edits run server-side; readout echoes the same engine. <!-- req:blender-grease-pencil-0029 -->

Honest partials: viewport does not yet render evaluated strokes <!-- req:blender-grease-pencil-0030 -->
Raster fill (leakage/threshold) and texture brushes landed after
live (panel/server readout + draw pad echo, as physics/animation
slice 32 (issue #1609): `fillRegion` flood operator and
slices); fill leakage/threshold raster fill, texture brushes,
texture/textureFill brushes, contract in
geometry-nodes/compositor integration and PDF export stay open.
`.agents/requirements/blender-grease-pencil.md`.

slices); geometry-nodes/compositor integration and PDF export stay <!-- req:blender-grease-pencil-0031 -->

(position, radius, opacity, rotation, UV, vertex colour, weight). <!-- req:blender-grease-pencil-0032 -->
fill, eraser point/stroke/soft with radius/strength/hardness/
aspect/angle/jitter/stabilizer/pressure-curve defaults.
capture → server stroke), brush picker + radius/strength,
layers, materials, keyframe insert/duplicate/blank, frame scrub,
onion toggle, modifiers/effects add, SVG export readout.
