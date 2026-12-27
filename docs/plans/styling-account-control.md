# Styling: sidebar footer account control size vars (§M)

Contract for the STYLING-ENGINE §M box "Sidebar footer height +
account control size vars (footer height done §B; account control
size remains)".

## Problem

The account control is the one sidebar-footer surface whose geometry
is still hard-coded utility classes: expanded sidebar avatar
`size-8 rounded-lg` with `text-xs` initials, name `text-sm`, email
`text-xs`, chevron `size-4`, row `h-12 gap-2`; bar/activity avatar
`size-6` with `text-[10px]` initials. A profile cannot express a
circular macOS/ChatGPT avatar or a tighter VS Code account row
without a component branch, which the no-profile-special-cases rule
forbids.

## Vars (Shell group, registry + `index.css` defaults)

Stock defaults reproduce today exactly:

- `--account-control-height: 3rem` (expanded sidebar row, was `h-12`)
- `--account-control-gap: 0.5rem` (was `gap-2`)
- `--account-avatar-size: 2rem` (was `size-8`)
- `--account-avatar-radius: var(--radius-lg)` (was `rounded-lg`)
- `--account-avatar-font-size: 0.75rem` (initials, was `text-xs`)
- `--account-name-font-size: 0.875rem` (was `text-sm`)
- `--account-detail-font-size: 0.75rem` (email, was `text-xs`)
- `--account-chevron-size: 1rem` (was `size-4`)
- `--account-bar-avatar-size: 1.5rem` (bar/activity, was `size-6`)
- `--account-bar-avatar-radius: var(--radius-md)` (bar, was
  `rounded-md`; the activity placement stays circular via one
  `[data-account-variant='activity']` rule, as today)
- `--account-bar-avatar-font-size: 0.625rem` (was `text-[10px]`)

## Consumption

`AuthControls` account variants only, via Tailwind var utilities
(`size-(--account-avatar-size)`, `rounded-(--account-avatar-radius)`,
`text-(length:--account-name-font-size)`, …). The collapsed rail
keeps its exact geometry: the existing unlayered
`[data-collapsible='icon']` rules already override the row square and
avatar inset with `!important`/higher specificity, so raising the
expanded avatar never breaks the rail corner junction. Signed-out
rows are untouched.

## Profile data

- macOS + ChatGPT ship `--account-avatar-radius: 999px` (circular
  account avatar) in both colour modes.
- VS Code ships a tighter row: `--account-control-height: 2.5rem`,
  `--account-avatar-size: 1.5rem`, `--account-avatar-radius: 999px`.

No profile branches anywhere; data only.

## Verification

Unit tests pin registry group + stock defaults in `index.css`,
consumption in `AuthControls` (no hard-coded avatar/name/email sizes
left), collapsed-rail override still present, and profile data in
both modes. Theme-stack suite green; theme-drift unchanged apart
from pre-existing FAILs.
