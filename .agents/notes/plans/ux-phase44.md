# UX phase 44 — numeric-input adoption wave 11 (Vector/Image/3D panel fields)

Contract for the §18 Forms P1 remainder in `.agents/notes/UX-IMPROVEMENTS.md`
("the long tail of panel numeric fields"), after phases 32–42 adopted
the shared `NumericInput` across Settings, Document bars, Slide/Vector
inspectors, CAD and the optional variant. Phases 37 (3D sidebar),
40 (Music/Video), 41 (PCB/Image sections) and 43 (Document/Shell/
Search/3D sections) are built on merge-pending branches, so their
files stay untouched; this wave takes the remaining raw fields those
waves annotated: the Vector Appearance/Type helpers, the Image panel
itself, and the 3D panel transform grid.

## Problem

- Vector `AppearancePanel.NumberField` (11 call sites: stroke width,
  dash/gap, gradient stops, effect offsets…) writes
  `Number.parseFloat(event.target.value)` per keystroke: clearing a
  stroke width commits nothing visible while the controlled value
  fights retyping, decimal commas never parse.
- Vector `TypePanel.Num` (15 call sites: font size, tracking,
  baseline shift…) is uncontrolled `defaultValue` + blur commit:
  invalid text silently reverts, no Esc undo or arrow stepping,
  decimal commas do not parse.
- Image panel new-document width/height/resolution write
  `+e.target.value` per keystroke: clearing width commits 0, so
  Create can mint a 0-width document mid-edit.
- Image panel resize width/height are uncontrolled inputs read back
  through `document.getElementById` on click: empty/invalid text
  resizes to 0/NaN with no message.
- 3D panel transform grid (position/rotation/scale × XYZ) writes
  `Number(event.target.value) || 0` per keystroke: clearing a
  position axis teleports the object to the origin mid-edit.

## Contract

- Every site renders the shared `NumericInput` (draft-until-commit,
  Esc undo, ArrowUp/Down stepping Shift ×10, decimal comma/grouping,
  typed-unit conversion, clamp/step-snap, locale formatting,
  localised invalid message), with stable ids (`useId` in helpers)
  and the existing aria-labels.
- Vector helpers keep their call-site API: `NumberField`
  label/value/min/max/step/onChange and `Num` label/value/step/
  onCommit unchanged; bounds only where callers already declare them.
- Image new-document fields commit into the same form state
  (min 1, step 1 — a document dimension is a positive pixel count;
  no invented maximum).
- Image resize becomes number state seeded from the document
  (min 1, step 1), reseeded when the document dimensions change;
  the Resize button reads state, not the DOM.
- 3D transform fields keep step 0.1 and stay unbounded (negative
  position/rotation/scale are legitimate), committing through the
  same `updateSelected` transform write.
- Range sliders and selects keep their native controls. No new
  dependencies, settings, i18n keys or profile special cases.
  Client-only; hard-reload to see it.

## Verification

- Adoption pins extended in
  `.dev/tests/unit/numeric-input-adoption.test.ts`: the four touched
  files contain no `type="number"`, helpers render the shared
  control, resize no longer reads the DOM, bounds pinned.
- Biome clean on touched files; bun-build syntax ok for touched
  components. Full tsc/headless screenshot under parallel load is
  the standing caveat.
- Manual: Vector → select artwork → Appearance clear Stroke width
  (nothing commits), type `2,5`, Tab (2.5); Type clear Font size,
  Esc (reverts), type `abc` (previous kept + message); Image → New
  document clear Width (form keeps previous), type `1920`, Tab;
  resize fields clear + retype, Resize image; 3D Model → select
  Cube → clear Position X (cube stays), type `1,5`, Tab (moves),
  ArrowUp steps 0.1.
