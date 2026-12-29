# Blender Animation — slice 31 (§13 core)

Contract for parity §13 (.agents/notes/requirements/blender.md). Stacked on slice 30
(armature, §12). No new dependencies, no profile special cases.
Compound parity boxes stay unchecked with slice annotations.

## Model

`document.animation?: BlenderAnimationData` (absent on older scenes):
frame range/step, fps, preview range, time remapping (old/new),
auto-keying (on, add/replace, only active keying set), active action,
actions (fake user, slots), F-curves (data path + array index,
keyframes with type/interpolation/easing/handles, extrapolation,
modifiers), drivers (type, expression, variables), NLA tracks/strips
(blend mode, influence, extrapolation, repeat/scale/reverse, mute/
solo/lock), markers (camera bind), shape keys (basis + relative,
value, mute, pin), user keying sets.

## Engine (`packages/client/src/lib/blender/animation.ts`, pure, shared)

- `normalizeAnimation(document)`: junk repair, sort/dedupe keys.
- F-curve evaluation: constant/linear/Bézier (handle solve) +
  easing equations (sine…elastic, in/out/in-out), extrapolation
  constant/linear, modifiers generator/built-in/cycles/noise
  (deterministic)/limits/stepped.
- Keying: built-in + user keying sets resolve to data paths;
  insert keyframes from current object transforms (loc/rot/scale),
  auto-key replace/add; delete/duplicate/move/scale/snap/clean/
  sample/decimate keys (dope-sheet/graph tools).
- Actions: create/duplicate/fake-user/stash/push-down to NLA.
- NLA evaluation: strip time mapping + blend modes over base values,
  track mute/solo/lock, influence, extrapolation.
- Drivers: averaged/sum/min/max/scripted; expression namespace
  frame/pi + whitelisted math, variables from object transforms /
  distance / rotational difference — parsed, never eval'd.
- Shape keys: add (from mix), value/mute/pin, mirror/transfer by
  name, evaluated offsets summary.
- Bake action: sample evaluated values per frame step into a new
  action; markers add/rename/bind camera; timeline readout
  (frame, keyframe neighbours, marker hits).

## Procedures (auto-MCP)

`blender.animation`, `blender.animationEvaluate` (values at frame:
action + NLA + drivers), `blender.animationOperator`.

## Panel

Animation sidebar section: frame scrub + range/fps, play state
(client clock), insert keyframe (loc/rot/scale), keying set picker,
auto-key toggle, action list, curve readout at frame, markers,
NLA tracks/strips, drivers, shape keys, bake.

Honest partials: viewport does not yet apply evaluated transforms
live (panel/server readout is the echo, as physics slice 29);
audio sync, cache playback and export sampling stay open.
