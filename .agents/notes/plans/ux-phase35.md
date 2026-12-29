# UX phase 35 — numeric-input adoption wave 2 (Document bars + Keychain OTP)

Contract for the §18 Forms P1 remainder in `.agents/notes/UX-IMPROVEMENTS.md`
("the long tail of panel numeric fields"), after phase 34 shared the
`NumericInput` component and adopted it in the port fields and the
Document insert-table bar.

## Problem

The Document Shapes and SmartArt bars each carry a local
`numberField` helper rendering a raw `type="number"` input whose
change handler writes `Number(event.target.value) || 0` on every
keystroke: clearing a shape width commits 0 (which the normaliser
then clamps to its minimum, so the shape jumps while you type),
decimal commas do not parse, there is no Esc undo, no arrow
stepping beyond the native spinner, and no locale formatting. The
Keychain OTP editor's digits/period/counter fields have the same
shape through `EditField type="number"`: clearing digits commits
the fallback 6 mid-edit, and the clamp bounds live only in the
change handler.

## Contract

- **Document Shapes bar**: `numberField` renders the shared
  `NumericInput` (draft-until-commit, Esc undo, ArrowUp/Down
  stepping with Shift ×10, decimal comma, clamp/snap, locale
  formatting, invalid text keeps the previous value). Bounds match
  `normalizeDocumentShape`: width/height 0.3–40 cm, outline width
  0–12 pt, margin 0–2 cm; rotation 0–359 step 5 (the normaliser
  wraps, the field clamps to the same circle).
- **Document SmartArt bar**: same helper swap; width 4–40 cm and
  height 3–40 cm, matching `normalizeSmartArt`.
- **Keychain OTP editor**: digits (4–10), period (5–300 s, unit
  `s`) and counter (≥0) render `NumericInput` with a visible
  label, replacing the `EditField type="number"` fields; the
  handler-side clamps/fallbacks go away because the control only
  commits valid clamped values. Clearing a field no longer
  commits a fallback mid-edit.
- No new dependencies, settings or i18n keys (the invalid message
  reuses `settingsNumberInvalid` inside `NumericInput`); no
  profile special cases — the bars and editor keep their layout,
  only the field behaviour changes.

## Verification

Existing `.dev/tests/unit/numeric-input.test.ts` covers the engine;
`.dev/tests/unit/numeric-input-adoption.test.ts` gains phase 35 wiring
pins (both Document bars and the OTP editor render `NumericInput`
with their bounds, no raw `type="number"` remains in those files).
Biome + bun-build syntax on touched files; full tsc/headless
screenshot under parallel load is the standing caveat.
