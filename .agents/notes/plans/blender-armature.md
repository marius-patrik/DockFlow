# Blender Armature & Rigging — slice 30 (§12 core)

Contract for parity §12 (.agents/notes/requirements/blender.md). Stacked on slice 29
(physics, §11). No new dependencies, no profile special cases.
Compound parity boxes stay unchecked with slice annotations.

## Model

`document.armatures?: BlenderArmature[]` (absent on older scenes).
An armature is a data-block optionally bound to an object:

- bones: id, name, parent, head/tail (rest, armature space), roll,
  envelope distance + head/tail radius, B-bone segments + easing,
  inherit scale/rotation, local location, connected, deform flag,
  collection membership, custom shape (object, scale, wireframe),
  pose transform (location / Euler rotation / scale), bone
  constraint stack (IK, spline IK, stretch-to, copy
  location/rotation/scale/transforms, action, limit
  location/rotation, damped track, track-to) with target
  object + subtarget bone, influence, IK chain count/iterations.
- collections: name, solo, hidden, colour.
- display: octahedral/stick/b-bone/envelope/wire, show names/axes,
  in-front, fade unselected; pose position vs rest position.
- pose library: named pose assets (per-bone pose transforms),
  applied with a blend factor.
- skin bindings: mesh object + mode (automatic / envelope /
  empty groups). Weights themselves live in the mesh vertex
  groups (paint data, slice 17) named after deform bones — one
  weight store, as in Blender.

## Engine (`packages/client/src/lib/blender/armature.ts`, pure, shared)

- `normalizeArmatures(document)`: junk repair — dedupe ids/names,
  break parent cycles, clamp numerics, drop unknown collections.
- Edit operators: add/remove armature, add bone, extrude,
  subdivide, duplicate, delete, dissolve (children reparent),
  separate selected bones into a new armature, update bone.
- Collections: add, assign bone, update (solo/hide/colour).
- Pose: set pose transform, clear pose (loc/rot/scale/all),
  copy/paste pose flipped (L/R mirror by name), save/apply pose
  asset with blend, apply pose as rest pose, rest/pose toggle.
- Naming: auto-name L/R by head x sign, flip names, symmetrize
  (mirror bones across X, replacing same-named counterparts).
- Selection helpers: hierarchy, mirror, by collection.
- Constraints: add/remove/update on a bone.
- Skinning: parent-with-weights modes write vertex groups —
  automatic (inverse-distance to bone segments, normalised,
  top-4), envelope (falloff inside envelope distance), empty
  (zero groups). Weight tools: normalize all, clean (threshold),
  limit total, quantize, mirror weights (nearest mirrored
  vertex), fix deform bones (groups only for deform bones),
  remove unused groups, sort groups by bone hierarchy.
- Evaluation: posed head/tail per bone through the parent chain
  (Euler pose rotation about head, inherit flags honoured),
  rest-position mode returns rest transforms; linear-blend
  skinning deform of a bound mesh's vertices from its vertex
  groups; motion paths sampled across pose-library assets;
  warnings (zero-length bone, disconnected child, deform bone
  without group, group without bone).

## Procedures (auto-MCP)

`blender.armatures` (read + catalogue), `blender.armatureEvaluate`
(posed bones, deformed vertices for a binding, motion paths,
warnings), `blender.armatureOperator` (all operators above).
Edits run server-side; the panel echoes the same engine.

## Panel

Rigging & Armature sidebar section: add armature, bone list with
parent indent, add/extrude/subdivide/duplicate/delete/dissolve,
bone settings (deform, connected, envelope, B-bone segments),
pose rotation sliders + clear pose, collections add/assign/solo/
hide, display type + names/axes/in-front, rest/pose toggle,
pose library save/apply, skin selected mesh (automatic/envelope/
empty) + weight tools, evaluated posed-bone readout.

## Honest scope

Pose evaluation is FK through the parent chain; IK/spline-IK/
stretch-to constraints are modelled and catalogued but not
solved yet. Automatic weights are inverse-distance, not
heat-diffusion. Weight-paint brushes stay in §6 paint; this
slice adds the rigging weight tools. Rigify generation,
retargeting and shape-key drivers remain (§12 remainder).
