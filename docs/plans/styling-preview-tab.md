# Styling: preview-tab label vars (STYLING-ENGINE §O)

Preview (ephemeral) editor tabs exist (`editor.previewTabs`,
`src/lib/preview-tabs.ts`): single-click open reuses one slot, shown
italic, double-click / edit / Keep Open makes it permanent. The italic
was a hard-coded Tailwind class in `DockviewTab`, so no profile or user
could change or remove it. This slice moves preview-tab label styling
into the theme-var system like every other tab surface.

## Contract

- Theme vars (group `Tabs`, registered in `theme-registry.ts`, stock
  defaults in `index.css`, editable in Settings → Theme):
  - `--tab-preview-font-style` (text, stock `italic`; `normal` removes
    the slant, `oblique` also accepted by CSS)
  - `--tab-preview-font-weight` (text, stock `inherit`)
  - `--tab-preview-foreground` (colour, stock `inherit` — follows the
    tab foreground, active or not)
  - `--tab-preview-opacity` (text, stock `1`)
- Consumption: `DockviewTab` marks the label span
  `dockflow-tab-label` and drops the hard-coded `italic` class;
  `index.css` styles
  `.dockflow-tab-content[data-preview-tab] .dockflow-tab-label` from
  the vars. The `data-preview-tab` attribute already exists.
- Defaults reproduce stock exactly (italic, inherited weight/colour,
  full opacity). Any profile layer may ship other values as data;
  the VS Code profile ships `--tab-preview-font-style: italic`
  explicitly in both colour modes (its exact-match look), which any
  other profile can equally override to `normal`.
- No new settings, dependencies, or profile branches. Theme-drift
  gate: registry defaults and `index.css` defaults agree.

## Verification

Unit tests (`tests/unit/preview-tab-style.test.ts`): vars registered
in `Tabs` with stock defaults present in `index.css` and consumed via
`var(...)`; `DockviewTab` carries no hard-coded italic and keeps the
`data-preview-tab` hook; VS Code profile data ships italic in both
modes; profile-identity grep stays clean.
