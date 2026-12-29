# UX phase 39 — numeric-input adoption wave 6 (optional variant + Document bars)

Contract for the §18 Forms P1 remainder in `.agents/notes/requirements/ux.md`
("the long tail of panel numeric fields (per-panel helpers in
3D/CAD/PCB/Image/Video/Music/Document bars)"), after phase 38
adopted the shared `NumericInput` in the CAD sections and phase 37
(branch `agent/ux-phase37`, merge-pending) in the 3D Model sidebar.
This wave builds the optional-value variant phase 38 annotated as
the blocker, then adopts it in the remaining Document bars
(Picture, Chart). PCB/Image/Video/Music helpers remain for later
waves; the CAD optional fields (power W, max-mass filter) can adopt
the same variant next.

## Problem

- `NumericInput` requires a `number`, so fields whose value is
  legitimately unset cannot use it: picture width/height
  (`number | null`, empty = natural size) and chart axis
  min/max/major unit (`number | null`, empty = Auto) still render
  raw `type="number"` inputs writing on every keystroke — clearing
  picture width commits `null` mid-edit and the picture jumps to
  natural size while retyping; clearing an axis bound commits
  Auto immediately.
- The Chart bar's other numeric fields (error bars, gap width,
  overlap, width/height, series explosion, data-sheet cells) write
  `Number(event.target.value) || 0` per keystroke: clearing a data
  cell commits 0 and redraws the chart mid-edit, decimal commas
  do not parse, invalid text is swallowed.

## Contract

- `OptionalNumericInput` joins `NumericInput` in
  `packages/client/src/components/NumericInput.tsx`, sharing one implementation:
  same draft-until-commit, Esc undo, ArrowUp/Down stepping
  (Shift ×10), decimal comma/grouping, typed-unit conversion,
  clamp/step-snap, locale formatting and localised invalid
  message. Differences: `value: number | null`, committing empty
  text commits `null` (the placeholder — e.g. "Auto" — shows
  while unset), and arrow-stepping from unset starts from
  `min ?? 0`. Invalid non-empty text keeps the previous value,
  including keeping `null`.
- Document Picture bar: width/height render
  `OptionalNumericInput` with the bounds the old markup declared
  (0.1–100 cm, step 0.1); clearing commits `null` only on
  blur/Enter, so the picture keeps its size while retyping.
- Document Chart bar: `numberField` renders `NumericInput`,
  `nullableField` renders `OptionalNumericInput` (placeholder
  "Auto" unchanged), and data-sheet cells render `NumericInput`
  with per-cell ids and the existing aria-labels. Bounds match
  the chart normaliser where it clamps (error bars 0–100,
  gap width 0–500, overlap −100–100, width 4–40 cm,
  height 3–30 cm, explosion 0–100); axis bounds and data cells
  stay unbounded (negative values are real data). Steps preserve
  typed precision: percent/cm fields step 1 / 0.1 as labelled,
  axis bounds and cells step 0.01 so two-decimal values survive
  arrow stepping and commit formatting.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Adoption pins extended in
  `.dev/tests/unit/numeric-input-adoption.test.ts`: the optional
  variant exists with empty-commits-null wiring, Picture/Chart
  bars render the shared controls with no `type="number"` or
  keystroke `Number(event.target.value)` writes left, bounds
  pinned.
- Biome clean on touched files; bun-build syntax ok for touched
  components. Full tsc/headless screenshot under parallel load is
  the standing caveat.
- Manual: Document → select a picture → clear Width (picture
  keeps its size), type `2,5`, Tab (commits 2.5, height follows
  with lock on), clear + Tab (natural size); Insert → Chart →
  clear a data cell (chart unchanged), type `-1,5`, Tab; clear
  Axis min + Tab (Auto placeholder), type `abc` (previous kept +
  message), Esc mid-edit reverts.
