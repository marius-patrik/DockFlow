# UX phase 36 — numeric-input adoption wave 3 (canvas inspectors)

Contract for the §18 Forms P1 remainder in `.agents/notes/requirements/ux.md`
("the long tail of panel numeric fields (canvas-editor
inspectors)"), after phase 35 adopted the shared `NumericInput` in
the Document bars and Keychain OTP editor.

## Problem

Two shared inspector helpers still render raw `type="number"`
inputs, so every field behind them inherits the old behaviour:

- **Slide inspector** (`SlideInspector.tsx` `Num`, 12 fields:
  transition/advance durations, shape X/Y/width/height, rotation,
  opacity, font size, line height, outline width, animation
  duration/delay) writes `Number(e.target.value) || 0` on every
  keystroke — clearing shape width commits 0 (clamped to 0.05 by
  the handler, so the shape collapses while you type), decimal
  commas do not parse, no Esc undo, no locale formatting.
- **Vector side panels** (`illustrator/panel-controls.tsx` `Num`,
  shared by the Brushes/Symbols/Transparency/Data/Effects/Export/
  Prepress/Structure/Workspace/File/Drawing panels) commits on
  blur only, but clearing the field commits nothing and silently
  reverts, invalid text is swallowed without a message, decimal
  commas do not parse, and there is no Esc undo or arrow stepping
  beyond the native spinner.

## Contract

- Both helpers render the shared `NumericInput` (draft-until-
  commit, Esc undo, ArrowUp/Down stepping with Shift ×10, decimal
  comma/grouping, typed-unit conversion, clamp/step-snap, locale
  formatting, invalid text keeps the previous value with the
  localised message). Helper signatures stay compatible: callers
  keep passing label/value/step/onChange (Slide) or
  label/value/step/onCommit (Vector); each helper gains optional
  `min`/`max`/`unit` forwarded to the control.
- Field ids come from React `useId` inside each helper, so
  repeated labels (two "Fidelity" fields, X/Y pairs) never
  collide in the DOM; the visible label stays associated via
  `aria-label`.
- **Slide bounds match the existing handler clamps**, now enforced
  by the control instead of after-the-fact `Math.max/min`:
  durations/delay/advance `min 0` unit `s` (typed `500ms`
  converts), width `min 0.05`, height `min 0.02`, opacity
  `0–1`, outline width `min 0`; geometry fields step `0.01` so
  typing keeps the two-decimal precision the inspector already
  displayed (Shift+Arrow still moves 0.1). Handler-side clamps
  that the control now guarantees are removed.
- **Vector helper** keeps its compact right-aligned `w-20`
  presentation; no bounds are invented for its callers (their
  engines clamp), only the field behaviour changes.
- No new dependencies, settings or i18n keys (the invalid message
  reuses `settingsNumberInvalid` inside `NumericInput`); no
  profile special cases.

## Verification

Existing `.dev/tests/unit/numeric-input.test.ts` covers the engine;
`.dev/tests/unit/numeric-input-adoption.test.ts` gains phase 36 wiring
pins (both helpers render `NumericInput` with `useId`, no raw
`type="number"` or `Number(... ) || 0` remains in either file,
Slide bounds present). Biome + bun-build syntax on touched files;
full tsc/headless screenshot under parallel load is the standing
caveat.
