# Styling: zoom level scaling all geometry (§B)

Contract for the STYLING-ENGINE §B box "Zoom level setting scaling
all geometry (VS Code `window.zoomLevel` equivalent)".

## Problem

Whole-interface zoom exists as the general, theme-managed
`appearance.uiScale` setting (UX phase 11): CSS `zoom` on the root
element scales px and rem alike, independent of browser zoom, with
`view.zoom-in/out/reset` commands on `mod+alt+=/-/0`. But the range
stops at 80–150%, short of both reference behaviours:

- VS Code's `window.zoomLevel` steps well past 150% (and below 80%).
- The §K accessibility target is a usable interface at 200% zoom;
  at a 150% cap the setting itself cannot reach it.

## Change

- Range widens to **50–200%**: `UI_SCALE_MIN = 50`,
  `UI_SCALE_MAX = 200` in `packages/client/src/lib/ui-scale/resolve-ui-scale.ts`
  (the single clamp every stored/imported/profile value passes
  through), and the Settings slider (`settings.json`,
  `appearance.uiScale`) declares the same min/max, step 5,
  default 100 unchanged.
- Command steps become the familiar browser/VS Code ladder
  `50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200`
  (`UI_SCALE_STEPS`); stepping from an off-ladder slider value still
  lands on the next rung and sticks at both ends.
- Feature-tip copy (EN/CS/SK) states the new 50–200% range.
- No new setting, no profile special case: `appearance.uiScale`
  stays theme-managed, so a profile can ship any zoom in range as
  layout data exactly as before. Stock default 100% reproduces
  today; existing stored values inside 80–150% are untouched, and
  values outside the old range now clamp at the wider bounds
  instead of the narrower ones.

## Verification

Unit tests pin the clamp at both new bounds, junk → 100, the full
step ladder end to end (including off-ladder snaps and sticking at
50/200), and that the settings schema slider min/max agree with
`UI_SCALE_MIN/MAX` so the two declarations cannot drift.
