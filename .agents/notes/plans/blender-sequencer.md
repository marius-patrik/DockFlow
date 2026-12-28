# Blender Video Sequencer — slice 34 (§16)

Contract for the Video Sequencer core. Compound parity boxes in
`.agents/notes/parity/blender.md` §16 stay unchecked until every clause is
verified end-to-end (standing convention); §16 lines are annotated
with what this slice lands. No new dependencies, no profile
special cases.

## Model (`document.sequencer`, optional, old scenes valid)

- Timeline: fps, frame range, preview range, current frame, snap
  settings (strips/markers/current frame, magnetic threshold),
  markers (name, frame, camera binding), channel count, active
  strip, selection mode.
- Preview: scopes (histogram/waveform/vectorscope/luma), safe
  areas, metadata overlay, proxy render size, cache display.
- Strips: movie, image, image sequence, sound, scene, mask, meta,
  adjustment, text, colour, effect (crossfade/gamma-cross/wipe/
  glow/transform/speed/multicam/blur), transition fades. Each strip:
  channel, start/duration, source start/duration, speed, reverse,
  freeze, retiming keys, lock/mute/select, colour tag, blend mode,
  alpha + fade in/out, crop, transform (position/scale/rotation),
  proxy + cache settings, colour space, deinterlace, premultiply,
  modifiers (colour balance/curves/hue correct/bright-contrast/
  mask/white balance/tonemap), sound volume/pan/pitch + keyframes
  + waveform peaks, text font/size/colour/alignment/box/shadow/
  outline/wrap, scene camera + time mode + render overrides, mask
  reference, meta children, effect inputs + parameters.

## Engine (`src/lib/blender/sequencer.ts`, pure, shared)

- `normalizeSequencer(document)`: junk repair, clamped values,
  unique ids, default colour + text + sound strips so the timeline
  evaluates out of the box.
- `evaluateSequencer(document, frame)`: active strips by channel,
  source-frame mapping (speed/reverse/freeze/retiming keys),
  effective alpha (blend/fades/transition progress), composited
  mean colour, audio mix (volume/pan/pitch per sound strip with
  keyframe interpolation), visible text, scopes computed from the
  composited colour + strip colours, warnings (overlap on channel,
  effect without inputs, muted/locked state).
- `sequencerPlan(document)`: frame list over preview/full range,
  duration seconds, strip/channel counts, overlap conflicts,
  audio mixdown plan, output description tied to §15 render
  settings (format/fps/resolution when present).
- `snapFrame(document, frame)`: magnetic snap to strip edges,
  markers and current frame within threshold.
- Operators: updateSettings, addStrip, removeStrip, duplicateStrip,
  splitStrip (soft/hard cut), slipStrip, slideStrip, moveStrip
  (channel/frame), renameStrip, toggleLock, toggleMute,
  selectStrip, setSpeed, toggleReverse, freezeFrame, addRetimingKey,
  addTransition, addEffect, addModifier, removeModifier,
  groupMeta, ungroupMeta, addMarker, removeMarker,
  setPreviewRange, setCurrentFrame, multicamSelect, copyStrip,
  pasteStrip, updateStrip.

## Procedures (auto-MCP)

`blender.sequencer`, `blender.sequencerEvaluate` (evaluation +
plan), `blender.sequencerOperator`.

## Panel

Video Sequencer sidebar section: fps/range readout, frame scrub,
strip list by channel (select, mute, split, duplicate, remove),
add-strip type picker, transition/effect buttons, evaluation
readout (active strips, mean colour, audio mix, scopes summary,
warnings). Edits run server-side; readout echoes the same engine.

Honest partials: no decoded movie/sound media playback or waveform
extraction in this slice — strips reference sources, evaluation is
the timeline/blend/audio-mix/scopes model over strip colours and
parameters; final frame production stays with §15 render output.
Drag-drop from file browser, dopesheet strip animation and live
preview surface remain.
