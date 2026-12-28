# Styling slice: window backdrop tint + sidebar material (§D/§M)

Status: implemented 2026-12-27 (branch `agent/styling-material-backdrop`).
Checklist: `.agents/notes/STYLING-ENGINE.md` §D "Window backdrop tint follows
accent/wallpaper (mica)" and §M "Sidebar material var separate from
shell (vibrancy)". Chat/spacing/dock-rail/motion/contrast/density/
sidebar-toast/token-aliases/panel-generic/structured-editors/
verification/dock-preview/geometry-probe are built on unmerged
branches or merged; this slice takes the two material boxes no branch
covers.

## Why

Material presets (`appearance.material`) only reached the dock and
overlays: the window backdrop itself never tinted, so mica looked like
flat with a blurry dock, and the sidebar had no material of its own —
macOS vibrancy (translucent sidebar over the window backdrop) was
inexpressible as profile data, which is exactly what the
customisation system must be able to say.

## Contract

General theme vars (Material group, defaults reproduce stock):

- `--window-backdrop-tint` (colour, default `transparent`): a tint
  layer painted over `--shell-background` on the app root
  (`[data-window-backdrop]`). The mica preset sets it to
  `color-mix(in oklch, var(--dockflow-accent)
  calc(var(--window-backdrop-tint-strength) * 1%), transparent)`, so
  the backdrop follows the accent setting / accent preset / profile
  `--primary` automatically — no JS, no profile branch.
- `--window-backdrop-tint-strength` (number, default 6): percent of
  accent in the mica tint; explicit tint values win over the preset
  as with every material var.
- `--window-backdrop-image` (text, default `none`): wallpaper layer
  between tint and shell background (`url(...)` or any CSS image /
  gradient). Size/position vars `--window-backdrop-size` (`cover`) and
  `--window-backdrop-position` (`center`) complete it.
- `--sidebar-material-background` (colour, default `transparent`),
  `--sidebar-material-blur` (length, `0px`),
  `--sidebar-material-saturation` (number, `1`): consumed by the
  sidebar region container (`[data-shell-region-container="sidebar"]`,
  a new attribute distinguishing the region root from element
  wrappers that also carry `data-shell-region`). Stock is transparent
  over the shell backdrop; a profile sets a translucent background +
  blur for vibrancy. Reduce-transparency collapses blur/saturation
  and forces the background opaque, like every material surface.

Profile data (no special cases): Windows ships
`appearance.material: "mica"`; macOS ships `"vibrancy"` plus sidebar
material vars in both colour modes. Any profile can express either.

## Verification

Unit tests assert registry defaults, CSS consumption (backdrop layers,
mica accent chain, sidebar container rule, reduce-transparency
collapse) and profile data. Theme-drift gate must stay at its pinned
baseline (new vars registered + present in `:root`).
