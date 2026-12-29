# UX phase 38 — numeric-input adoption wave 5 (CAD sections)

Contract for the §18 Forms P1 remainder in `.agents/notes/UX-IMPROVEMENTS.md`
("the long tail of panel numeric fields (per-panel helpers in
3D/CAD/PCB/Image/Video/Music/Document bars)"), after phase 36
adopted the shared `NumericInput` in the Slide/Vector inspectors
and phase 37 (branch `agent/ux-phase37`, merge-pending) in the 3D
Model sidebar. This wave takes the CAD sections; PCB/Image/Video/
Music/Document-bar helpers remain for later waves.

## Problem

The CAD sidebar sections render raw `type="number"` inputs that
write `Number(event.target.value)` (often `|| 0`) on every
keystroke:

- CAM / CAM-advanced `numberField` helpers (stock offsets, depth,
  stepdown, stepover, scallop height, thread pitch, probe deltas…)
  — clearing Depth commits 0 mid-edit.
- Customisation preferences (precision, autosave seconds, snap
  increment — clearing snap silently commits the `|| 1` fallback).
- Electronics placement (origin XYZ, rotation, wall clearance).
- Materials (custom-material fields, texture scale/rotation/bump,
  decal width — clearing decal width commits the old scale, so the
  field can never be emptied to retype).
- Generative (mass target %, safety factor, force Z, material cost),
  Simulation (temperature, force Z, deformed scale), Sheet Metal
  stock size, Drawing print-calibration measurement, History
  configuration parameter values (uncontrolled `defaultValue` +
  blur commit; invalid text silently reverts with no message),
  Documents autosave interval minutes (clamped 1–120).

Decimal commas do not parse, there is no Esc undo, no locale
formatting, and invalid text is swallowed.

## Contract

- Every number-valued field above renders the shared
  `NumericInput` (draft-until-commit, Esc undo, ArrowUp/Down
  stepping with Shift ×10, decimal comma/grouping, clamp/step-snap,
  locale formatting, invalid text keeps the previous value with
  the localised message). Field ids stay as they are where they
  exist; repeated fields (origin axes, material fields, history
  parameters) keep unique ids / aria-labels.
- Steps preserve typed precision: mm/degree/fraction fields use
  step 0.01 (scallop height 0.001, stepover fraction 0.01),
  integer fields (precision, autosave, thread starts, nest
  quantity, mass target %) step 1. Bounds only where the old
  markup declared them (mass target 5–100, safety factor ≥ 0.1,
  material cost ≥ 0); no invented bounds elsewhere — engines keep
  clamping as before.
- Optional/string fields stay raw in this wave and are annotated
  as the remainder: Electronics component power W (optional,
  empty = unset), Generative max-mass filter (empty = no filter),
  Materials face index + canvas calibration strings. They need an
  optional-value variant of the control, not a forced number.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Adoption pins extended in `.dev/tests/unit/numeric-input-adoption.test.ts`:
  each CAD section renders `NumericInput`, no
  `Number(event.target.value)` keystroke writes remain in the
  adopted files, bounds/steps pinned.
- Biome clean on touched files; bun-build syntax ok for touched
  sections. Full tsc/headless screenshot under parallel load is
  the standing caveat.
- Manual: CAD → CAM → clear Depth (nothing commits), type
  `2,5`, Tab (commits 2.5); Esc mid-edit reverts; Customisation →
  clear Snap increment (no fallback commit), type `abc`
  (previous kept + message); Electronics origin/rotation;
  Materials decal width clear + retype; History parameter edit.
