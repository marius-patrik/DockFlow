# Customisation audit

> **Status (2026-12-29): dated audit snapshot.** Everything configurable is the governing rule; remaining rework below is BACKLOG under the TODO freeze. Defect counts are zero in CI — no ratchets/baselines/budgets. Schema is `settings.yaml`; user-visible surfaces are Appearance (all appearance settings) and Preferences.

Date: 2026-12-27. Scope: every customisation surface — theme variables,
settings schema, profile layers, shell layout, pinned placement, icons,
keybindings, context menus, toolbar/omnibar contributions — audited
against two rules:

1. **Parameters support all styling.** Every visual dimension, colour,
   spacing, radius, font, icon and layout choice is expressible through
   settings / profile layers, with no code change.
2. **No profile special cases** (hard rule, `.agents/AGENTS.md`). No
   profile gets special-case components or `if (profile === …)` branches;
   a look a profile needs becomes a general option for all profiles.

Method: registry/schema/profile cross-checks by script, plus pattern
counts over `src/` excluding vendored `components/hairline` and
`components/react-bits` (lint-exempt vendor, mostly unused; see F9).

## System inventory (what exists)

| Surface | Mechanism | Size |
| --- | --- | --- |
| Theme variables | `src/lib/theme.ts` registry → ThemeEditor + `appearance.themeVars` (per mode) + profile `color.json` | 191 registered (+12 this audit) |
| Preferences/Appearance | repo-root `settings.yaml` schema, custom renderer, localStorage + Postgres, per-profile snapshots | dated count below |
| Profiles | folder of layer JSONs (`layout/color/ui-icons/file-icons/context-menu`), stacking, user tweaks preserved, zip import/export, VS Code theme import | 6 built-ins |
| Shell layout | element registry + regions + edit mode, `general.shellLayout`, hidden regions | ~29 elements |
| Pinned placement | sidebar / activity-bar (side/top/bottom) / hidden / dock-floating | 6 placements |
| Icons | ui/file packs, colour modes + tints, size/stroke, panel/file mappings, custom SVG uploads | settings layers |
| Keybindings | registry, rebindable | — |
| Context menu | per-target hide/rename/regroup/reorder + custom actions, `context-menu.json` layer | — |
| Toolbar / omnibar | contribution registries per active panel | — |

Profile layers only set `THEME_MANAGED_KEYS`; resolution is
defaults → stack → user tweaks. Monaco, xterm and Mermaid derive from
theme vars. Spacing utilities derive from `--spacing`; radius utilities
from `--radius`; root font size scales rem-based sizing.

## Verdict

The architecture is right and the hard rule holds in code: **zero
profile-identity branches** (`profile === 'vscode'` etc.) anywhere in
`src/`. The gaps are coverage gaps — styling that never got a parameter —
concentrated in panel interiors and canvas editors, plus a few
enum-shaped special cases that should become parameter sets. The shell
chrome is the most parameterised part; panels are the least.

## Findings

### F1. Unregistered theme vars: profiles set what the editor can't show (fixed)

`parseThemeOverrides` accepts any `--*` var, so profile layers could set
vars that `THEME_VARIABLES` never registered: they applied, but were
invisible in the ThemeEditor (no label/type/range/reset). The VS Code
profile set 11 (`--activitybar-horizontal-height/-icon-size`,
`--omnibar-chip-radius`, `--sidebar-header-font-weight/-transform/
-icon-display`, `--titlebar-align`, `--statusbar-align`,
`--tab-pill-height`, `--tab-spacing`, `--text-sm`), Windows 1, and CSS
consumed `--sidebar-header-letter-spacing` unregistered.

**Fix (this audit):** all 12 registered in `src/lib/theme.ts` with
defaults matching the CSS fallbacks, so they are editable/resettable
like every other var. Remaining class: vars defined in `index.css` but
not registered because they are *derived* (`--density-*`,
`--shell-spacing`, `--chrome-*-height`, `--motion-duration-*`,
`--dv-*` Dockview mapping, `--color-*` Tailwind mapping, `--radius-*`
steps, `--text-*` scale). Derived is correct — but see F5/F6: several
derivations have hardcoded inputs a profile cannot reach.

### F2. Tailwind palette classes bypass every profile (mostly fixed)

76 palette-class occurrences (`text-green-500`, `bg-red-500`, …) in app
code: status/severity/state colours hardcoded per component, ignoring
theme, accent, light/dark and profile. Semantic vars already existed
(`--success/--warning/--info/--destructive`, mapped to utilities).

**Fix (this audit):** all occurrences in clean files migrated to
semantic utilities (Repository state/severity/actions/discussions/gists,
chat gateway dots, sync status, CAD constraint states, PDF search
highlight, hunk review); merged-state purple maps to
`--terminal-magenta` (profile syntax palette). 15 remain, all in files
with parallel in-flight edits (keychain strength scale, document
template thumbnail, terminal/keychain status dots, file-icon folder
colour, GitHub connect check, PDF redaction outline) plus 2 legitimate
content colours (PDF note-pin ink on user-chosen highlight colour,
slide table border). The count is a zero-defect CI gate (F10).

### F3. Canvas/editor chrome hardcoded (3D fixed; rest backlog)

- **3D Model viewport** (fixed this audit): scene background, grid,
  lights, selection/edit overlay, light/camera helpers were literal
  `0x…` colours. Now read from theme vars (`--background`, `--border`,
  `--muted-foreground`, `--foreground`, `--highlight-color`,
  `--warning`, `--info`) via `themeColorHex`, re-synced on `<html>`
  style/class mutation — same pattern as Monaco/xterm.
- **CAD sketch** (fixed this audit): entity/constraint state colours
  were hex literals; now `var(--info/--warning/--success/--destructive/
  --muted-foreground)` in SVG paint.
- **PCB editor**: layer colours, selection, DRC markers are literal hex
  in `BoardEditor.tsx`. Layer colours are domain data (KiCad colour
  schemes are user settings there) — needs a colour-scheme settings
  layer, not theme vars.
- **Image/Vector/Diagram/Slide/Sheet/Music/Video**: document-content
  colours (swatches, highlight palette, slide themes, node fills) are
  legitimately data. Their *chrome* (checkerboard, selection outlines,
  grid, guides) is partly literal — audit per panel when next touched.
- **Diagram (Mermaid)**: correctly var-driven already.

### F4. Enum special cases that should be parameter sets

No profile branches, but three general options are shaped as named
looks with hardcoded geometry inside each branch:

- **`appearance.windowControls: macos | windows | custom`** — one
  renderer in `shell-elements.tsx` over the registered
  `--window-control-*` parameter set (button box, disc, glyph
  size/opacity/stroke, flex order, hover/disabled). macOS/Windows are
  preset variable bundles in `index.css`, pinned as data in the
  macos/windows profile colour layers; a third look needs no code.
- **`appearance.tabStyle: pill | molded | filled | flat`** and
  **`appearance.highlightStyle`** (7 values) — CSS keyed by
  `html[data-…]` in `index.css`. Geometry is now shared (good); paint
  differs per enum. Acceptable as style presets *if* every paint input
  is a var; verify per style, then document as preset-over-parameters.
- **`general.pinnedPlacement: dock-floating`** — magnification dock is
  a distinct surface component. It is a general placement (any profile
  may use it), so it does not break the hard rule; the retired
  `dock-edge` correctly became `activity-bar-bottom`. Keep, but its
  size/magnification/labels settings should cover all its geometry.

### F5. Density and motion: derived vars, hardcoded inputs

`--density-*` (26 vars) are registered theme vars; the 3-value
`appearance.density` enum is a preset bundle in `index.css` writing
them, and an explicit theme-var value wins over the preset, so a
profile expresses a custom density as data. `--motion-duration-*`/
`--motion-ease-*` are likewise registered (defined in `:root`);
`appearance.motion` reduced/off and OS reduced-motion collapse
durations with `!important` and always win over profile values.

### F6. Type scale and px/rem split

`--text-xs…2xl` ratios are fixed in `@theme`; only `--text-sm` was
profile-set (now registered). Register the whole scale (or a
`--text-scale-ratio` input). Separately, 126 `text-[<n>px]` literals
and px-based chrome vars do not follow `appearance.fontSize` (root rem
scaling) — profiles that set font size get inconsistent chrome.
Prefer rem in chrome vars; reserve px for hairlines/targets.

### F7. Panel interiors: fixed sidebars, icon sizes, font sizes

- Panel sidebars are fixed widths (`w-56/60/64/72` in Keychain, Git,
  3D, PCB, Image, Vector, CAD, Music, Browser, Document, PDF…) — not
  resizable, not persisted, no setting. Main sidebar has
  `appearance.sidebarWidth`; panels need the same treatment (shared
  resizable panel-sidebar component, per-panel persisted width).
- ~390 `size-4`/`size-3.5` icon literals vs `--icon-size` /
  `appearance.iconSize`: icon size setting only reaches components that
  read the icon theme. Same for `strokeWidth={…}` literals (12).
- 874 named text-size classes are fine (scale-driven, F6), but
  `font-medium/semibold/bold` (224) and tracking literals have no
  weight/tracking parameters — a profile cannot flatten typography
  (VS Code/ChatGPT looks want 400/500 only). Add `--font-weight-*`
  inputs or map utilities to vars.

### F8. Defaults duplicated in two places (drift risk)

Theme defaults live in both `theme.ts` (dark/light per var) and
`index.css` (`:root`/`.dark`/`.light`); 9 registered vars have no
`index.css` default and rely on fallbacks at consumption sites.
Nothing in verify checks the two agree. Rework: generate the CSS
defaults from the registry (or a verify check comparing them), and
require a consumption-site fallback or CSS default for every var.

### F9. Vendor components are unthemeable by construction

Hairline (319) + React Bits (242) carry thousands of literal colours/
sizes and are `@source not` + lint-exempt; only 4 hairline components
are actually sourced. Any vendor component adopted into the UI must be
re-skinned to vars at adoption time, or it silently breaks every
profile. Currently adopted ones (code-block, prompt-composer,
streaming-answer, tool-call) need a check.

### F10. No gate prevented any of this (fixed)

Verify had no customisation checks. **Fix (this audit):** two zero-defect
gates in `.dev/scripts/ratchets.ts` — `paletteColorClasses` and
`profileIdentityBranches` (both must be zero; no baselines). Recommended next
gates: profile layer vars ⊆ registry; registry defaults = CSS
defaults (F8); new `text-[<n>px]` count.

### Smaller gaps

- Menubar structure is hardcoded in `shell-elements.tsx` (menus as
  code, not data) — known slice in `.agents/notes/plans/vscode-profile.md`.
- `general.startPanel` options are stale (old panel names, missing new
  panels) — schema should derive from the panel registry.
- Shadow scale: `--shadow-sm/md/lg` registered, but `shadow-xl/2xl/xs`
  uses (2) fall back to Tailwind defaults.
- z-index literals (37) and opacity literals (109) have no layering/
  opacity parameters; `--disabled-opacity` exists but is rarely used.
- Dialog/popover widths (`w-72`, `max-w-sm`…) are per-component
  literals; no `--popover-width`/`--dialog-width` inputs.
- Scrollbar, selection, focus ring, overlay blur: correctly var-driven.

## Legitimate non-theme colours (not findings)

Document content (highlight/font palettes, slide themes, diagram node
fills, image swatches, PCB layer colours as domain scheme), brand/file
icons in brand mode, annotation ink on user-chosen colours, and
canvas-consumer fallbacks in `themeColorHex(name, fallback)` calls.

## Fixes landed with this audit

1. 12 unregistered vars registered in `src/lib/theme.ts` (F1).
2. Palette classes → semantic utilities across Repository, chat, sync
   status, CAD, PDF search, hunk review (F2; 76 → 15).
3. 3D viewport + CAD sketch colours from theme vars, live on theme
   switch (F3).
4. Zero-defect gates: `paletteColorClasses`, `profileIdentityBranches` (F10).

## Rework backlog (general options, in order)

1. ~~Window-controls parameter set; macOS/Windows as profile presets (F4).~~ Done.
2. ~~Density/motion inputs as theme vars, enums as presets (F5).~~ Done.
3. Type scale registration + weight/tracking inputs; px→rem in chrome
   vars and `text-[<n>px]` burn-down (F6/F7).
4. Shared resizable panel sidebar with persisted per-panel width (F7).
5. Icon size/stroke through `--icon-size` everywhere (F7).
6. Registry→CSS default generation or verify equality check; profile
   vars ⊆ registry gate (F8/F10).
7. PCB colour-scheme settings layer; per-panel chrome colour pass for
   Image/Vector/Sheet/Music/Video (F3).
8. Remaining 15 palette classes when their files are next touched (F2).
9. Menubar-as-data; startPanel options from panel registry.
