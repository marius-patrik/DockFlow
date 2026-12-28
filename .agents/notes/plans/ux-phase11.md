# UX phase 11 — UI zoom levels

Contract for the §11 P1 box in `.agents/notes/UX-IMPROVEMENTS.md`: "Zoom levels
(UI scale 80–150%) as a setting + shortcuts, independent of browser
zoom; layout survives each step."

## Problem

`appearance.fontSize` only scales rem-based type; px-sized chrome
(spacing token, tab bars, rails) never moves, so there was no way to
make the whole interface bigger or smaller — the browser's own zoom
was the only lever, and it fights the app's fixed geometry.

## Contract

- **Setting** `appearance.uiScale` (slider 80–150, step 5, default
  100) in Settings → Appearance beside UI font size. Theme-managed
  like `appearance.fontSize`, so profiles carry it as layer data and
  per-profile snapshots keep each profile's scale.
- **Apply** in `applySettings`: CSS `zoom` on `<html>` (scales px
  and rem alike, independent of browser zoom), `data-ui-scale`
  stamped for inspection. A patch that omits the key keeps the live
  scale; junk values resolve to 100, out-of-range clamps
  (`resolveUiScale`, pure, one function per file in
  `src/lib/ui-scale/`).
- **Shortcuts**: `view.zoom-in` / `view.zoom-out` /
  `view.zoom-reset` commands (palette, cheat sheet, rebindable)
  stepping 80/90/100/110/125/150 (`stepUiScale`). Default bindings
  are `mod+alt+=` / `mod+alt+-` / `mod+alt+0` because `mod+=/-/0`
  already belong to the Browser and PDF panels' own zoom — the
  shell must not steal them.
- Zoom writes go through `updateSettingsValues`, so they persist
  localStorage + Postgres like every setting.
- What's-new entry names the surface.

## Verification

- Unit tests `tests/unit/ui-scale.test.ts`: clamp/default/rounding,
  step walk both ways, ends stick, off-step values step to the
  nearest level.
- Biome clean on touched files; bun build syntax check.
- Layout survival at each step is by construction (zoom reflows
  like a narrower/wider window); headless screenshot set remains
  the §11 breakpoint box's acceptance, not claimed here.
