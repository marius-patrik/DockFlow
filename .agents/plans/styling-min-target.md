# Styling: minimum target size var (§J)

Contract for the STYLING-ENGINE §J box "Minimum target size var
enforced in verify geometry probe".

## Problem

The 24px target floor is hard-coded in four places: the
`--chrome-element-height` floor, `--collapsed-rail-button-size`, the
registry default for the collapsed rail, and the global
`button { min-height/min-width }` rule. A profile cannot express a
different floor (VS Code's status bar is 22px; a touch-first profile
wants 44px) and the geometry probe cannot assert the floor because
it is not a token it can read.

## Var

- `--min-target-size: 24px` (Density group, registry + `index.css`
  default, slider 16–64px). Stock default reproduces today exactly.

## Consumption

- `--chrome-element-height: max(var(--min-target-size), …)` — bar
  buttons, rail buttons and tab pills keep one square size.
- `--collapsed-rail-button-size: max(var(--chrome-element-height),
  var(--min-target-size))` (CSS + registry default string).
- Global button floor: `min-height/min-width: var(--min-target-size)`
  (WCAG 2.2 AA target-size rule, now token-driven).

## Probe enforcement

`ProbeInput.minTargetSize` (px, optional for back-compat). When set,
`measureTargets` emits a `target-size` measurement per bar-region
(x-axis) element height and per pinned button's smaller dimension;
below `minTargetSize − 0.5px` tolerance is `fail`, otherwise `pass`.
The edit-mode overlay reads the live var via `computedThemeVar`, so
raising the token immediately flags undersized chrome, and the same
engine backs the future headless verify assertions (§Y).

## Profile data

VS Code ships `--min-target-size: 22px` in both colour modes: its
22px status bar is the exact-match target, so the floor follows the
profile instead of the probe failing its own reference layout. Any
profile can ship a larger floor (touch) the same way — no branches.

## Verification

Unit tests pin the registry/CSS default, every consumption site,
VS Code data in both modes, and probe pass/fail at/above/below the
floor (bar elements + pinned buttons, absent token = no checks).
Theme-stack + geometry-probe suites green; theme-drift unchanged
apart from pre-existing FAILs.
