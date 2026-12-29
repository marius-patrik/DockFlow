# UX phase 41 — numeric-input adoption wave 8 (PCB + Image)

Contract for the §18 Forms P1 remainder in `.agents/notes/requirements/ux.md`.
Phases 32–39 adopted the shared `NumericInput` in Settings, ports,
Document bars, Keychain OTP, Slide/Vector inspectors, CAD sections
and the optional-value variant; phase 37 (3D sidebar, branch
`agent/ux-phase37`) and phase 40 (Music/Video, branch
`agent/ux-phase40`) are merge-pending, so their files stay untouched.
This wave adopts the remaining PCB and Image numeric fields.

## Problem

Every `type="number"` field in the PCB sections (Board Setup copper
layers, Graphics origins, Placement helper + exact position,
Preferences helper, Routing tune target, Schematic symbol position,
Zones helper) and Image sections (Analysis sampler/scale/window,
Collaboration comment pin, Options number fields, Timeline delay/
tween, Type/Shape font/position/shape fields) writes
`Number(event.target.value)` per keystroke: clearing copper layers
commits the fallback 2, clearing a zone clearance or origin commits
0, clearing a footprint X commits 0 on blur with no undo, decimal
commas do not parse, and invalid text is swallowed or coerced.

## Contract

- Each field renders the shared `NumericInput` (draft-until-commit,
  Esc undo, ArrowUp/Down stepping Shift ×10, decimal comma/grouping,
  typed-unit conversion, clamp/step-snap, locale formatting,
  localised invalid message) with a stable id (`useId`-derived for
  helper-rendered fields) and label association (`htmlFor` where a
  label wraps the control, `aria-label` where it does not).
- Bounds/steps only where the old markup or handler declared them:
  copper layers 1–32 step 1; footprint position step 0.25;
  symbol position step 1.27; zone helper keeps its caller step
  (default 0.05); Preferences helper keeps caller step/min/max;
  comment pin 0–100; Options fields keep catalogue min/max/step;
  delay unit `ms` so `2s` converts. Unbounded fields stay unbounded
  (negative coordinates are real data) with steps preserving typed
  precision (mm/px fields step 0.01–1 as labelled).
- Range sliders keep native `type="range"` (continuous control, not
  a text field). No new dependencies, settings, i18n keys or profile
  special cases. Client-only; hard-reload to see it.

## Verification

- Adoption pins in `.dev/tests/unit/numeric-input-adoption.test.ts`
  extended with the phase-41 wiring (shared control present, no raw
  `type="number"` left in the adopted PCB/Image sections, bounds
  preserved); numeric engine + i18n-parity suites green.
- Biome clean on touched files; bun-build syntax ok.
