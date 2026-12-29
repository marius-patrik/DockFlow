# Styling §T — breadcrumb height/font vars

Status: done 2026-12-27 (branch `agent/styling-breadcrumb`).
Checklist: `.agents/notes/requirements/styling-engine.md` §T, "Breadcrumb height/font vars"
(the note said no breadcrumb UI existed; `EditorBreadcrumbs` landed
with the VS Code settings long tail, hard-coded `px-2 py-0.5 text-xs
text-muted-foreground`, `gap-0.5`, `rounded-sm`, `size-3` chevron).

## Contract

- General customisation, no profile special cases: the bar's geometry
  and colours become theme vars (Editor group, registered in
  `theme-registry.ts`, defaults in `index.css` `:root`, consumed by
  `[data-editor-breadcrumbs]` rules). Stock defaults reproduce the
  current bar exactly (20px tall, 8px inline padding, 2px gaps,
  12px font, muted foreground, foreground active segment, accent
  hover).
- Vars: `--breadcrumb-height`, `--breadcrumb-padding-x`,
  `--breadcrumb-gap`, `--breadcrumb-font`, `--breadcrumb-font-size`,
  `--breadcrumb-font-weight`, `--breadcrumb-foreground`,
  `--breadcrumb-active-foreground`, `--breadcrumb-separator-color`
  (chains from `--breadcrumb-foreground`),
  `--breadcrumb-separator-size`, `--breadcrumb-hover-background`,
  `--breadcrumb-hover-foreground`, `--breadcrumb-item-padding-x`,
  `--breadcrumb-item-radius`.
- `EditorBreadcrumbs` keeps layout/behaviour (folder segments open
  Explorer, file segment `aria-current`); only the hard-coded
  size/colour classes move to the vars via data attributes.
- Profile data only: VS Code ships 22px height, 13px font, its
  breadcrumb foreground/active colours and a transparent hover
  background in both colour modes. Any profile/user can do the same.

## Verification

Unit tests `.dev/tests/unit/breadcrumb-style.test.ts`: vars registered in
the Editor group with stock defaults present in `index.css`,
consumption rules reference every var, no hard-coded size/colour
classes left in `EditorBreadcrumbs`, VS Code values as data in both
modes, profile-identity grep clean. Theme-drift shows no new drift.
