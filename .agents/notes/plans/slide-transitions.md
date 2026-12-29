# Plan + contract: Slide §6 Transitions (slice 16)

Status: implemented. Module contract for slide transitions; parity state lives in `.agents/notes/requirements/slide.md`.
No new dependencies, no profile special cases.

## Scope

- Full gallery: None + Subtle (Fade, Push, Wipe, Split, Reveal,
  Random Bars, Shape, Uncover, Cover, Flash Once, Appear, Cut) +
  Exciting (Morph recorded, Dissolve, Checkerboard, Blinds, Clock,
  Ripple, Honeycomb, Glitter, Vortex, Shred, Switch, Flip, Gallery,
  Cube, Doors, Box, Zoom, Ferris Wheel, Conveyor, Rotate, Window,
  Orbit, Pan, Dynamic Content recorded). Each kind renders in
  present mode via a CSS keyframe plan (transform/clip/opacity/
  filter), direction-aware where the kind takes a direction.
- Effect Options per kind: direction (from left/right/top/bottom,
  diagonals where PowerPoint offers them), orientation
  (horizontal/vertical), in/out, shape (circle/diamond/plus/box),
  through black, pattern (horizontal/vertical), spokes (1/2/4/8),
  content scope (whole slide / placeholders) for Dynamic Content.
  Options a kind does not take are not offered.
- Preview: play button replays the transition on the canvas;
  auto-preview toggle replays on apply (persisted per deck).
- Timing: duration spinner, sound (built-in catalogue synthesised
  with WebAudio — no audio assets shipped; other sound file as
  data URL, loop until next sound recorded + honoured in present
  mode), advance on click, advance after, apply to all.
- Per-slide transition stored; thumbnail star (existing) + sorter
  transition label; section/first-slide: apply to section, Morph
  pairing note (first slide of a Morph pair has no partner).
- Remove transition; transition painter (copy timing+effect to
  another slide, double-click lock like Format Painter).
- Reduced motion: deck toggle + `prefers-reduced-motion` media
  query fall back to a short fade (or none) in present mode;
  heavy kinds degrade to fade when the toggle is on.
- PPTX round-trip: every kind maps to its DrawingML transition
  element (`p:fade`, `p:push`, `p:wipe`, `p:split`, `p:cover`,
  `p:pull` (Uncover), `p:randomBar`, `p:circle`/`p:diamond`/
  `p:plus`/`p:wedge` (Shape/Clock), `p:cut`, `p:dissolve`,
  `p:checker`, `p:blinds`, `p:comb`, `p:strips`, `p:wheel`,
  `p:newsflash`, `p:zoom`, `p:random`, `p:switch`, `p:flip`,
  `p:gallery`, `p:cube`, `p:doors`, `p:box`, `p:ferris`,
  `p:conveyor`, `p:rotate`, `p:window`, `p:orbit`, `p:pan`,
  `p:glitter`, `p:vortex`, `p:shred`, `p:ripple`, `p:honeycomb`,
  `p:reveal`, `p:flashOnce` via `p:cut thruBlk`, Morph via
  `p14:morph` extension, Dynamic Content via `p:fade` +
  recorded scope). Sound exports as `p:sndAc` built-in name;
  custom sound file recorded (media part embedding §23).
  Import parses all of the above back.

Honest partials (boxes annotated, not faked): Morph interpolation
itself is §17 (kind + pairing + PPTX extension recorded here);
Dynamic Content placeholder-vs-slide animation renders whole-slide
with scope recorded; built-in sounds are synthesised equivalents,
not Microsoft's audio files.

## Model

`slideTransitionSchema` gains defaulted fields: `kind` enum grows
to the full catalogue, `direction`, `orientation`, `inOut`,
`shape`, `throughBlack`, `pattern`, `spokes`, `contentScope`,
`sound` (built-in id / 'none' / 'custom'), `soundDataUrl`,
`soundLoop`. Deck gains `transitionAutoPreview`,
`transitionReducedMotion`. Old decks parse unchanged.

## Engine / server / panel

Pure engine `packages/client/src/lib/slide-transitions.ts`: catalogue with
categories + option specs, `normalizeTransition` (junk-tolerant,
option pruning per kind), `transitionPlan` (CSS animation name +
keyframes + duration after reduced-motion), sound catalogue +
synth parameters, apply/remove/paint/apply-to-all/apply-to-section
deck ops, Morph pairing report, PPTX element name mapping.
Server procedures (auto-MCP): `presentations.transitionsCatalogue`,
`transitionOp` (apply/remove/paint/applyAll/applySection/plan/
pairing). Panel: Transitions inspector section (gallery grouped
Subtle/Exciting, effect options, preview, timing, sound, painter,
reduced-motion + auto-preview toggles). Present mode uses the
plan + plays sound; thumbnail star + sorter label. EN/CS/SK.

## Verification

Unit tests for engine; slide-smoke checks (catalogue size, plan
direction/reduced-motion, paint/section ops, PPTX transition
round-trip for representative kinds incl. Morph extension);
Biome on touched files; bun-build section + server. Full
tsc/headless under parallel load is integration debt.
