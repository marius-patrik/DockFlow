# UX phase 32 — unit-aware numeric inputs, format-on-blur

Contract for the §18 Forms P1 item in `.agents/notes/requirements/ux.md`
("smart defaults … format-on-blur with undo; unit-aware numeric
inputs"), scoped to the one shared settings number control so every
numeric setting inherits it.

## Problem

Settings `type: "number"` fields render a controlled native number
input whose change handler writes `0` the moment the field is
cleared, so editing "2000" into "500" first persists 0 (and any
side effect of 0). There is no clamping to the schema min/max, no
step snapping, no locale decimal comma (CS/SK users type `1,5`),
no grouping, and units exist only inside some labels ("(px)",
"(ms)") — typing `2s` into a millisecond field is impossible.

## Contract

- **Schema**: `SettingField.unit?: string`; `settings.json`
  annotates numeric/slider fields whose value carries a unit
  (`px`, `ms`, `s`, `min`, `h`, `%`, `MB`, `×`). Defaults are
  unchanged, so `settings-defaults.ts` does not move.
- **Pure engine** `packages/client/src/lib/numeric-input/` (one function per file,
  unit-tested):
  - `parseNumericInput(text, unit)` → `number | null`. Accepts
    grouping spaces (incl. NBSP/narrow NBSP), decimal comma or dot
    (when both appear the last one is the decimal separator),
    a leading sign, `k`/`M` magnitude suffixes, and a trailing
    unit. Convertible units convert into the field unit: time
    (`ms`/`s`/`min`/`h`) and data (`KB`/`MB`/`GB`, decimal).
    Anything else is `null`, never a guess.
  - `formatNumericInput(value, { locale, step })` → grouped,
    locale-decimal text with exactly the step's decimal places
    (trailing zeros trimmed for step ≥ 1).
  - `commitNumericInput(text, field)` → clamped to min/max,
    snapped to step (anchored at min when present), float noise
    rounded away; `null` for unparseable text.
- **Control** `NumberSettingControl`: draft text while editing —
  nothing persists until commit (blur or Enter), so clearing the
  field is safe. Esc reverts the draft (undo before commit).
  ArrowUp/Down steps by `step` (Shift = ×10), committing each
  step. Invalid text on commit reverts to the current value and
  flags `aria-invalid` with a localised message; the unit renders
  as a suffix adornment and the accepted range is the tooltip.
  `inputMode="decimal"`, tabular numbers.
- **Slider readout** uses the same formatter + unit.
- New i18n key EN/CS/SK: `settingsNumberInvalid`.
- No new dependencies or settings; no profile special cases.

## Verification

Unit tests (`.dev/tests/unit/numeric-input.test.ts`): parsing
(grouping, decimal comma, both separators, sign, magnitude,
unit conversion both ways, junk → null), formatting (locale
grouping/decimal, step decimals), commit (clamp, snap anchored
at min, float-noise rounding, invalid → null).
