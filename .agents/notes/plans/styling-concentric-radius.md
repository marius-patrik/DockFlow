# Styling §G — concentric radius completion

Contract for the remaining §G box: "Concentric-radius rule encoded:
inner radius = outer − inset, computed not hand-set (omnibar pill,
dock buttons)". Menu items already follow the rule
(`--menu-item-radius` = `--menu-radius` − `--menu-padding`).

## Rule

A surface nested inside a rounded container at a uniform inset derives
its corner radius from the container, floored at zero:

```
inner = max(0px, outer − inset)
```

The derivation is the registered default expression of the inner var,
so it stays live when a profile or user changes the outer radius or
the inset, and an explicit inner value (profile data or theme-editor
override) still wins — the same contract as `--menu-item-radius` and
the radius scale steps.

## Surfaces

- **Dock buttons**: `--dock-button-radius` defaults to
  `max(0px, calc(var(--dock-radius) - var(--dock-padding)))`
  (stock: 1rem − 4px). The macOS profile pins `0.75rem` as data and
  keeps its look; `--icon-container-radius` already chains from the
  dock button radius.
- **Omnibar inner elements** (Cmd+K badge, submit button disc): new
  `--omnibar-chip-radius` defaults to
  `max(0px, calc(var(--omnibar-radius) - var(--shell-spacing)))` —
  the chip/badge inset inside the pill is exactly one spacing token
  on every side (shell spacing contract). Stock pill (999px) stays a
  pill; a squarer profile (VS Code ships `--omnibar-radius: 6px`)
  gets a 2px inner radius instead of a full pill inside a square bar.

## Non-goals

- Activity-bar buttons: the bar itself is square-edged against the
  window (no outer radius to be concentric with); their radius var
  stays independent.
- Tab pills: nested in the main card at the tab-strip inset, but the
  card radius and tab radius are independent design choices in every
  reference profile (VS Code tabs square inside a square editor);
  `--tab-radius` stays independent.
- No profile special cases: profiles express any deviation as var
  data in their colour layer.
