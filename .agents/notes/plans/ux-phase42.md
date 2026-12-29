# UX phase 42 — numeric-input adoption wave 9 (CAD optional + panel fields)

Contract for the §18 Forms P1 remainder in `.agents/notes/requirements/ux.md`
("the long tail of panel numeric fields"), after phase 38 adopted
the shared `NumericInput` in the CAD sidebar sections, phase 39
built `OptionalNumericInput`, phase 40 (branch `agent/ux-phase40`,
merge-pending) adopted Music/Video and phase 41 (branch
`agent/ux-phase41`, merge-pending) PCB/Image. This wave finishes
CAD: the optional/string fields phase 38 annotated, plus the raw
fields in `CadPanel` itself. Phase 37 (3D sidebar) files stay
untouched.

## Problem

Seven raw `type="number"` sites remain in CAD:

- Electronics component power (`powerW`, empty = unset) writes
  `Number(event.target.value) || undefined` per keystroke: clearing
  unsets immediately, typing `0,5` never parses, and a real 0 W is
  indistinguishable from unset.
- Generative max-mass filter is a string state parsed per render:
  decimal commas do not parse, invalid text silently filters
  everything out (`massGrams <= NaN` is false).
- Materials face index and canvas calibration (from/to/distance)
  are string states: clearing leaves `''`, which applies as face
  `''` or calibrates with `Number('') === 0` and throws.
- `CadPanel` selected-feature scalar and tuple fields are
  uncontrolled `defaultValue` + blur commit: invalid text is
  silently reverted with no message, decimal commas do not parse,
  no Esc undo or arrow stepping.
- `CadPanel` extrude depth writes per keystroke and refuses 0, so
  clearing does nothing visible while the field shows empty and
  retyping fights the controlled value.

## Contract

- Every site renders the shared control (draft-until-commit, Esc
  undo, ArrowUp/Down stepping Shift ×10, decimal comma/grouping,
  typed-unit conversion, clamp/step-snap, locale formatting,
  localised invalid message), with stable ids and the existing
  aria-labels.
- Electronics power renders `OptionalNumericInput`
  (`value: powerW ?? null`, empty commits `undefined`, placeholder
  `W` unchanged), bounds matching the server schema/normaliser
  (0–10000 W, step 0.1, unit `W`).
- Generative max-mass becomes `number | null` state (null = no
  filter) rendering `OptionalNumericInput` (min 0, step 1, unit
  `g`, placeholder unchanged); the filter compares against the
  number directly.
- Materials face index becomes `number` state (min 0, step 1)
  rendering `NumericInput`; applying writes the numeric key.
  Calibration becomes `{ from, to, distance }` number state
  rendering `NumericInput` (from/to step 0.01, distance min 0
  step 1 unit `mm`); `calibrateCanvas` still validates distinct
  points and positive distance and its error still surfaces.
- `CadPanel` feature scalar/tuple fields render `NumericInput`
  (step 0.01 so two-decimal values survive stepping; unbounded —
  feature parameters include negative coordinates) committing
  through the same `updateFeature` calls; extrude depth renders
  `NumericInput` (step 0.1, unit `mm`) and keeps refusing a
  committed 0 (depth 0 is not a solid), now stated by keeping the
  previous depth instead of fighting the controlled value.
- Range sliders and selects keep their native controls (continuous
  / enumerated input). No new dependencies, settings, i18n keys or
  profile special cases. Client-only; hard-reload to see it.

## Verification

- Adoption pins extended in
  `.dev/tests/unit/numeric-input-adoption.test.ts`: CAD sections and
  `CadPanel` contain no `type="number"` and no keystroke
  `Number(event.target.value)` writes outside sliders/selects,
  optional-variant wiring and bounds pinned.
- Biome clean on touched files; bun-build syntax ok for touched
  components. Full tsc/headless screenshot under parallel load is
  the standing caveat.
- Manual: CAD → Electronics clear a component power (nothing
  unsets mid-edit), type `0,5`, Tab (0.5 W), clear + Tab (unset);
  Generative outcomes set Max mass `12,5`, Tab (filters), clear +
  Tab (all outcomes back); Materials face index clear + retype,
  calibration from/to/distance then Calibrate; select a feature,
  clear a parameter, Esc (reverts), type `abc` (previous kept +
  message), tuple entry ArrowUp steps; extrude depth clear,
  type `2,5`, Tab (2.5 mm).
