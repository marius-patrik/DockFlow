# Plan + contract: Slide §7 Animations (slice 17)

Status: built (2026-12-28), merge-pending stacked on slice 16.
Parity 190 checked / 406 open.
No new dependencies, no profile special cases.

## Scope

- Full effect catalogue: Entrance, Emphasis, Exit (basic / subtle /
  moderate / exciting tiers, PowerPoint names) and Motion Paths
  (lines, arcs, turns, shapes, loops, custom path points).
- Multiple animations per object, ordered; legacy single
  `shape.animation` (slice 2) reads as a one-item list and stays
  mirrored from the first entrance effect for older readers.
- Add Animation gallery (category + tier filter + search),
  change effect preserving timing, remove selected / all on
  object / all on slide, Animation Painter (copy to other
  objects, double-click lock).
- Effect options per effect: direction where the effect takes
  one, text sequence (as one object / all at once / by word /
  by letter / by paragraph level), chart grouping (one object /
  series / category / element), SmartArt grouping (one object /
  all at once / one by one / level by level).
- Timing: start (on click / with previous / after previous),
  duration, delay, reorder earlier/later, repeat (count / until
  next click / until end of slide), rewind when done,
  auto-reverse, smooth start/end, bounce end.
- Enhancement: sound (built-in catalogue names), after animation
  (don't dim / dim with colour / hide after / hide on next
  click).
- Animation Pane: effects grouped by click sequence with effect
  category, object name, start mode; play from selected / play
  all / stop (preview on canvas); numbered tags model for
  objects (click-sequence numbers).
- Triggers: start on click of another object; bookmark trigger
  recorded for media shapes.
- Present mode: click steps advance click groups; entrance
  objects hidden until their group, exit objects hide after
  theirs, emphasis/path effects animate in their group; CSS
  keyframe plan per effect (transform/opacity/clip/filter),
  direction-aware, motion paths via offset-path where supported
  with transform fallback recorded in the plan.
- Motion path editing: edit points (move/add/remove), reverse
  direction, open/close path, origin locked/unlocked.
- Copy animations between slides (painter across slides via
  engine op; paste copies recorded).
- PPTX round-trip: every effect maps to presetID + presetClass
  (entr/emph/exit/path) in the timing tree with nodeType from
  start mode, duration/delay; import parses preset effects back
  into the animations list (multiple per shape).

Honest partials (annotated, not faked): text by-word/by-letter
and chart/SmartArt grouping are modelled + unit-split in the
engine and recorded in PPTX as whole-object timing (sub-shape
timing tree §23); bookmark triggers recorded, media bookmark
firing depends on media playback events; custom path drawing is
point-list editing, freehand canvas capture pending; preset IDs
for effects beyond the slice-2 set are best-effort OOXML values,
round-trip exact within Dockflow by id+class.

## Model

`slideShapeSchema` gains `animations: SlideAnimationEntry[]`
(defaulted `[]`, max 50). Entry: `id`, `category`
(entrance/emphasis/exit/path), `effect` (catalogue id),
`start`, `durationMs`, `delayMs`, `direction`, `sequence`,
`repeatCount` (0 = once, -1 = until next click, -2 = until end
of slide), `rewind`, `autoReverse`, `smoothStartPct`,
`smoothEndPct`, `bounceEnd`, `afterEffect`, `dimColor`,
`sound`, `triggerKind` (none/click-shape/bookmark),
`triggerShapeId`, `triggerBookmark`, `pathKind`, `pathPoints`
({x,y} inches relative to shape), `pathClosed`,
`pathReversed`, `pathOriginLocked`. Old decks parse unchanged.

## Engine / server / panel

Pure engine `src/lib/slide-animations.ts`: catalogue + tiers +
option specs, `normalizeAnimationEntry` (junk-tolerant, option
pruning), `effectiveAnimations`, add/change/remove/reorder/
painter/copy ops, click-group + pane + numbered-tag models,
playback plan (per-step visibility + CSS keyframes), text/
chart/SmartArt unit splitting, motion-path geometry (catalogue
paths, point editing, reverse/close, SVG path), trigger
validation, timing summary. Server procedures (auto-MCP):
`presentations.animationsCatalogue`, `animationOp`
(add/change/remove/removeAllObject/removeAllSlide/reorder/
paint/copyToSlide/plan/pane). Panel: Animations inspector
section (gallery, pane, options, timing, enhancement, trigger,
path editing, preview, painter). EN/CS/SK.

## Verification

Unit tests for engine; slide-smoke checks (catalogue counts,
groups/tags, painter, path edit, playback visibility, PPTX
timing round-trip for entrance+emphasis+exit+path); Biome on
touched files; bun-build section + server. Full tsc/headless
under parallel load is integration debt.
