# Blender animation — contract (parity §13, slice 31) <!-- req:blender-animation-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:blender-animation-0002 -->
parity state and open clauses live in the owning requirements
checklist [`blender.md`](blender.md) §13. No new dependencies, no
profile special cases. Compound parity boxes stay unchecked with
slice annotations until every clause verifies.

## Model <!-- req:blender-animation-0003 -->

`document.animation?: BlenderAnimationData` (absent on older scenes): <!-- req:blender-animation-0004 -->
frame range/step, fps, preview range, time remapping (old/new),
auto-keying (on, add/replace, only active keying set), active action,
actions (fake user, slots), F-curves (data path + array index,
keyframes with type/interpolation/easing/handles, extrapolation,
modifiers), drivers (type, expression, variables), NLA tracks/strips
(blend mode, influence, extrapolation, repeat/scale/reverse, mute/
solo/lock), markers (camera bind), shape keys (basis + relative,
value, mute, pin), user keying sets.

## Engine (`packages/client/src/lib/blender/animation.ts`, pure, shared) <!-- req:blender-animation-0005 -->

- `normalizeAnimation(document)`: junk repair, sort/dedupe keys. <!-- req:blender-animation-0006 -->
- F-curve evaluation: constant/linear/Bézier (handle solve) + <!-- req:blender-animation-0007 -->
  easing equations (sine…elastic, in/out/in-out), extrapolation
  constant/linear, modifiers generator/built-in/cycles/noise
  (deterministic)/limits/stepped.
- Keying: built-in + user keying sets resolve to data paths; <!-- req:blender-animation-0008 -->
  insert keyframes from current object transforms (loc/rot/scale),
  auto-key replace/add; delete/duplicate/move/scale/snap/clean/
  sample/decimate keys (dope-sheet/graph tools).
- Actions: create/duplicate/fake-user/stash/push-down to NLA. <!-- req:blender-animation-0009 -->
- NLA evaluation: strip time mapping + blend modes over base values, <!-- req:blender-animation-0010 -->
  track mute/solo/lock, influence, extrapolation.
- Drivers: averaged/sum/min/max/scripted; expression namespace <!-- req:blender-animation-0011 -->
  frame/pi + whitelisted math, variables from object transforms /
  distance / rotational difference — parsed, never eval'd.
- Shape keys: add (from mix), value/mute/pin, mirror/transfer by <!-- req:blender-animation-0012 -->
  name, evaluated offsets summary.
- Bake action: sample evaluated values per frame step into a new <!-- req:blender-animation-0013 -->
  action; markers add/rename/bind camera; timeline readout
  (frame, keyframe neighbours, marker hits).

## Procedures (auto-MCP) <!-- req:blender-animation-0014 -->

`blender.animation`, `blender.animationEvaluate` (values at frame: <!-- req:blender-animation-0015 -->
action + NLA + drivers), `blender.animationOperator`. Edits run
server-side; the panel echoes the same engine.

## Panel <!-- req:blender-animation-0016 -->

Animation sidebar section: frame scrub + range/fps, play state <!-- req:blender-animation-0017 -->
(client clock), insert keyframe (loc/rot/scale), keying set picker,
auto-key toggle, action list, curve readout at frame, markers,
NLA tracks/strips, drivers, shape keys, bake.

## Preserved contract detail (former plan: blender-animation.md; disposition: preserved) <!-- req:blender-animation-0018 -->

Contract detail from the former plan that the rows above do not carry <!-- req:blender-animation-0019 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Blender Animation — slice 31 (§13 core) <!-- req:blender-animation-0020 -->

Contract for parity §13 (.agents/requirements/blender.md). Stacked on slice 30 <!-- req:blender-animation-0021 -->
(armature, §12). No new dependencies, no profile special cases.
Compound parity boxes stay unchecked with slice annotations.

action + NLA + drivers), `blender.animationOperator`. <!-- req:blender-animation-0022 -->

Honest partials: viewport does not yet apply evaluated transforms <!-- req:blender-animation-0023 -->
live (panel/server readout is the echo, as physics slice 29);
audio sync, cache playback and export sampling stay open.
