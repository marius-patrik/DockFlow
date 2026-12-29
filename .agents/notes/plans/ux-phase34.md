# UX phase 34 — numeric-input adoption beyond Settings

Contract for the §18 Forms P1 remainder in `.agents/notes/requirements/ux.md`
("numeric-input adoption beyond Settings"), after phase 32 built the
engine + Settings control and phase 33 covered smart defaults.

## Problem

Phase 32's draft-until-commit numeric field (clearing never writes 0,
Esc undo, arrow stepping, decimal comma, typed units, clamp/snap,
locale formatting) exists only inside Settings. Everywhere else,
numeric fields are raw `type="number"` inputs or plain text inputs
whose change handler writes `Number(event.target.value)` on every
keystroke — clearing a Document table column count writes 0, a port
field accepts `abc` until submit, and none of them format, clamp or
step consistently.

## Contract

- **Shared component** `packages/client/src/components/NumericInput.tsx` — the phase
  32 behaviour as a general control, props:
  `id`, `value: number`, `onChange(value: number)`, optional
  `min`/`max`/`step`/`unit`/`placeholder`/`className`/`disabled`,
  and aria passthrough (`aria-label`, `aria-required`,
  `aria-invalid`, `aria-describedby`) so form-error wiring
  (phases 30–31) keeps working. Draft text while editing; commit on
  blur/Enter via `commitNumericInput` (clamp + step-snap + typed-unit
  conversion); invalid text keeps the previous value with the
  localised `settingsNumberInvalid` message; Esc reverts; ArrowUp/
  Down steps (Shift ×10); unit suffix adornment; accepted-range
  tooltip when both bounds are known; external value changes replace
  a stale draft. No profile special cases.
- **Settings delegates**: `NumberSettingControl` becomes a thin
  adapter from `SettingField` to `NumericInput` — same behaviour,
  one implementation.
- **Adoption** (first wave, the forms phases 30–33 touched plus the
  Document insert bars):
  - Database connection dialog Port (1–65535) and SSH host Port
    (1–65535): string form state and validators stay; the control
    commits only valid clamped ports, so `abc`/99999 can no longer
    reach submit, and grouping/decimal input is normalised.
  - Document Insert Table columns/rows/column-width fields: clearing
    no longer writes 0 mid-edit; values clamp to the spec bounds.
- No new dependencies, settings or i18n keys.

## Verification

Existing `.dev/tests/unit/numeric-input.test.ts` covers the engine;
new `.dev/tests/unit/numeric-input-adoption.test.ts` pins the wiring
(shared component exists, Settings delegates, the three adoption
sites render `NumericInput` with their bounds, no raw
`type="number"` remains in the table bar).
