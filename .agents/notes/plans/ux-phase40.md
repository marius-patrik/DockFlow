# UX phase 40 — numeric-input adoption wave 7 (Music + Video)

Contract for the §18 Forms P1 remainder in `.agents/notes/requirements/ux.md`,
after phase 39 adopted the shared `NumericInput` /
`OptionalNumericInput` in the Document Picture/Chart bars. This wave
covers every remaining raw `type="number"` field in the Music and
Video panels (23 sites). PCB/Image helpers, the CAD optional fields
and the 3D sidebar (phase 37, merge-pending) remain for later waves.

## Problem

- Music automix length, creation start/length/fades/crossfade,
  offline cap and the settings `number` helper write
  `Number(event.target.value) || fallback` per keystroke: clearing
  automix length commits 20, clearing clip length commits 30,
  clearing a fade commits 0 — all mid-edit, and decimal commas do
  not parse.
- Video cast seek, snapshot burst/interval/scene threshold,
  subtitle style (size/bottom/opacity/outline), cue number and cue
  start/end, transport jump intervals and audio/subtitle delays do
  the same; clearing subtitle size commits the normaliser fallback
  100 and clearing a cue time commits 0, retiming the cue while
  retyping. The audio-delay field is uncontrolled `defaultValue` +
  blur commit, so invalid text commits `NaN`.

## Contract

- Every field above renders the shared `NumericInput`
  (draft-until-commit, Esc undo, ArrowUp/Down stepping Shift ×10,
  decimal comma/grouping, typed-unit conversion, clamp/step-snap,
  locale formatting, localised invalid message) with a stable id
  and its existing label/aria-label.
- Bounds match what the old markup/handler/normaliser already
  enforced: automix 2–200; creation start ≥0, length 1–3600,
  fades/crossfade 0–30; offline cap ≥0 (unit MB); music settings
  helper keeps its caller min/max/step; cast seek ≥0; snapshot
  count 1–60, interval ≥0.04 step 0.5, scene threshold
  0.05–0.95 step 0.05; subtitle size 50–300, bottom 0–45,
  opacity 0–1 step 0.05, outline 0–4 (the `normalizeSubtitleStyle`
  clamps, still applied on commit); cue number 1–cues.length;
  cue start/end ≥0 step 0.1 (`editCue` still enforces
  end ≥ start + 0.1); jumps 1–3600; delays −60000–60000 step 50
  (unit ms, so `2s` converts).
- Audio delay keeps apply-on-commit semantics (server reopens the
  stream): it now commits on blur/Enter through the shared control
  instead of the uncontrolled blur handler, and invalid text keeps
  the previous delay instead of committing `NaN`.
- No new dependencies, settings, i18n keys or profile special
  cases. Client-only; hard-reload to see it.

## Verification

- Adoption pins extended in
  `.dev/tests/unit/numeric-input-adoption.test.ts`: Music/Video files
  render `NumericInput` with no `type="number"` or keystroke
  `Number(event.target.value)` writes left, bounds pinned.
- Biome clean on touched files; bun-build syntax ok for touched
  components. Full tsc/headless screenshot under parallel load is
  the standing caveat.
- Manual: Music → Automix clear Length (nothing commits), type
  `12`, Tab; Creation clear Fade in, type `1,5`, Tab; Video →
  Subtitles clear Size % (style unchanged), type `150`, Tab; cue
  start clear + retype; Transport audio delay type `2s`, Tab
  (commits 2000 ms), type `abc` (previous kept + message).
