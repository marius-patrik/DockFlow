# UX phase 43 — numeric-input adoption wave 10

Contract for the §18 Forms P1 remainder in `.agents/notes/UX-IMPROVEMENTS.md`:
phases 32–42 covered Settings, smart defaults, port/table fields,
Document bars, Keychain OTP, Slide/Vector inspectors, CAD sections,
the optional variant, Document Picture/Chart and CAD optional/panel
fields (3D sidebar phase 37 and Music/Video/PCB/Image phases 40/41
are merge-pending, so their files stay untouched).

## Problem

Raw `type="number"` fields remain in surfaces built since the earlier
waves. Each writes `Number(event.target.value) || fallback` per
keystroke, so clearing a field commits 0 (or a fallback like loop
factor 0.5) mid-edit, decimal commas are rejected by the browser
control, and invalid text silently becomes the fallback:

- Document: Styles pane font size / space-after (optional, empty =
  inherit), Header/Footer page-number start-at (empty = continue),
  Wysiwyg custom font size / fit-text width drafts and zoom percent,
  page-setup margins.
- Repository: environment wait timer, branch-protection required
  approving reviews (both string state parsed at submit).
- Shell: shell-layout edit panel number/slider fields and the
  geometry slider's companion number box; Search editor context lines
  (clearing re-runs the search with 0 context).
- 3D sections built after phase 37's file list: Edit Mode sidebar
  (extrude/inset/proportional/bevel/loop/bisect), brush texture
  fields, UV angle/margin, Bake helper, Shader node float inputs and
  colour-ramp stop positions (raw `<input>`).

## Contract

- Every field above renders the shared `NumericInput`, or
  `OptionalNumericInput` where empty is a real state (style font
  size/space-after = inherit, start-at = continue, custom size /
  fit width drafts = unset). Draft-until-commit, Esc undo,
  ArrowUp/Down stepping (Shift ×10), decimal comma/grouping,
  typed-unit conversion, clamp/step-snap, locale formatting,
  localised invalid message.
- Bounds/steps preserve the old markup (`min`/`max`/`step`
  attributes); where the old handler clamped at submit (wait timer
  ≥ 0, reviews 0–6, start-at ≥ 1 rounded), the field carries those
  bounds. Units shown where the label already names one (pt, cm,
  %, minutes) so typed units convert.
- String-state fields become number state; submit payloads keep
  their exact shape. Wysiwyg drafts keep Apply-button semantics:
  the control commits into the draft on blur/Enter, Apply reads it.
- Stable ids + label association (`htmlFor` where a label wraps the
  control); existing aria-labels preserved.
- No new dependencies/settings/i18n keys; no profile special cases.
  Illustrator/Image panel fields and the phase 37/40/41 files are
  out of scope (parallel branches own them).

## Verification

Unit tests: adoption pins extended in
`.dev/tests/unit/numeric-input-adoption.test.ts` (each converted file
renders the shared control, no raw `type="number"` remains in them,
bounds/units pinned). Biome + bun-build syntax on touched files.
Full tsc/headless screenshot under parallel load remains
integration-verify debt.
