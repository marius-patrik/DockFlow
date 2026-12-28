# Styling §L — window-title element + title text vars

Status: done 2026-12-27 (branch `agent/styling-window-title`).
Checklist: `.agents/notes/STYLING-ENGINE.md` §L, last open box.

## Contract

- General shell element `window-title` (registry in
  `src/lib/shell-layout.ts`, renderer in `src/components/shell-elements.tsx`),
  placeable in titlebar/statusbar/sidebar like every other element,
  movable/removable/configurable in shell-layout edit mode, right-click
  Configure…/Remove via the existing shell-element context actions.
  No profile special cases: profiles place it and set vars as data.
- Text source is the existing `window.title` template setting
  (theme-managed, VS Code variables), expanded by the existing
  `formatWindowTitle`; with no template the element shows the active
  panel title, falling back to the app name. Pure resolver:
  `src/lib/window-title/resolve-window-title-text.ts`.
  `settingsKeys: ['window.title']` so Configure… edits the template.
- The element grows by default (`defaultFlexGrow: 1`) so alignment is
  meaningful in a bar; instance flex stays user-editable. It owns no
  spacing: region gap is the only separation, text truncates.
- Theme vars (Shell group, defaults reproduce stock text):
  `--window-title-align` (left/center/right), `--window-title-font`,
  `--window-title-font-size`, `--window-title-font-weight`,
  `--window-title-color`, `--window-title-letter-spacing`,
  `--window-title-transform`, `--window-title-max-width`,
  `--window-title-opacity`. Registered in `theme-registry.ts`,
  defaults in `index.css` `:root`, consumed by `[data-window-title]`.
- Profile data: macOS places the element in the titlebar in place of
  the spacer and ships `--window-title-align: center` (both modes);
  Windows places it after the menubar and ships align left +
  weight 400 (both modes). Any profile/user can do the same.

## Verification

Unit tests `tests/unit/window-title.test.ts`: resolver template /
panel / fallback / junk, registry entry + settings key exists,
theme vars registered with stock defaults present in index.css,
profile placement + align data. Theme-drift script shows no new drift.
