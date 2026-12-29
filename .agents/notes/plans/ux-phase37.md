# UX phase 37 — numeric-input adoption wave 4 (3D inspector fields)

Contract for the §18 Forms P1 remainder in `.agents/notes/requirements/ux.md`
("the long tail of panel numeric fields (per-panel helpers in
3D/CAD/PCB/Image/Video/Music/Document bars)"), after phase 36
adopted the shared `NumericInput` in the Slide and Vector
inspector helpers.

## Problem

The 3D Model sidebar carries the same private `NumberField`
helper copied into eleven property components (Curve, Metaball,
Text, Lattice, Modifier/Constraint stack, Point Cloud, Scene
Object, Surface, Volume, Paint, Sculpt — 121 call sites). Each
copy renders a raw `type="number"` input writing
`Number(e.target.value) || 0` on every keystroke: clearing a
field commits 0 mid-edit (a bevel depth, brush radius or object
scale collapses while you type), decimal commas do not parse,
there is no Esc undo, no invalid-text message and no locale
formatting. Eleven copies also mean eleven places to fix.

## Contract

- One shared `packages/client/src/components/blender/NumberField.tsx` renders the
  shared `NumericInput` (draft-until-commit, Esc undo,
  ArrowUp/Down stepping with Shift ×10, decimal comma/grouping,
  clamp/step-snap, locale formatting, invalid text keeps the
  previous value with the localised message). The eleven private
  copies are deleted; call sites keep passing
  label/value/step/onChange unchanged.
- Step stays a string prop at call sites (existing inventory:
  0.005–10) and converts to the control's numeric step; the
  stock default step is 0.05, matching ten of the eleven copies.
  The Modifier/Constraint stack copy defaulted to 0.1, so its
  step-less call sites (array offsets) gain an explicit
  `step="0.1"` — arrow stepping there is unchanged.
- Field ids come from React `useId` in the shared component; the
  visible label stays associated via `htmlFor`/`aria-label`.
- No bounds are invented for callers (their engines/handlers
  clamp, e.g. `Math.max(0, bevelDepth)` stays); only the field
  behaviour changes. The shared component accepts optional
  `min`/`max`/`unit` forwarded to the control for future waves.
- No new dependencies, settings or i18n keys (the invalid
  message reuses `settingsNumberInvalid` inside `NumericInput`);
  no profile special cases.

## Verification

Existing `.dev/tests/unit/numeric-input.test.ts` covers the engine;
`.dev/tests/unit/numeric-input-adoption.test.ts` gains phase 37
wiring pins (shared component renders `NumericInput` with
`useId`, none of the eleven files defines its own `NumberField`
or contains a raw `type="number"` /
`Number(e.target.value) || 0`, each imports the shared one).
Biome + bun-build syntax on touched files; full tsc/headless
screenshot under parallel load is the standing caveat.
