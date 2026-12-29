# VS Code theme colour keys (§29 batch 2)

Contract: the §29 keys that batch 1 (`.agents/notes/plans/vscode-color-keys.md`)
left open because they only resolved through a shared var whose value is
not the exact Dark Modern hex get dedicated general theme vars, real CSS
consumers, a `VSCODE_COLOR_MAP` entry pointing at the dedicated var, and
the exact Dark Modern value in the VS Code profile colour layer. No
profile branches, no new dependencies. Stock defaults alias the vars
they replace, so every other profile keeps its current look.

## Keys (key → dedicated var → consumer)

| Key | Var | Consumer |
|---|---|---|
| `scrollbarSlider.hoverBackground` | `--scrollbar-thumb-hover` | `::-webkit-scrollbar-thumb:hover` |
| `scrollbarSlider.activeBackground` | `--scrollbar-thumb-active` | `::-webkit-scrollbar-thumb:active` |
| `editorGroupHeader.tabsBackground` | `--editor-group-header-tabs-background` | Dockview tab-strip container background |
| `editorGroupHeader.tabsBorder` | `--editor-group-header-tabs-border` | Dockview tab-strip container bottom border |
| `panelTitle.activeForeground` | `--panel-title-active-foreground` | edge-group active tab label |
| `panelTitle.inactiveForeground` | `--panel-title-inactive-foreground` | edge-group inactive tab label |
| `panelTitle.activeBorder` | `--panel-title-active-border` | edge-group active tab bottom border |
| `sideBarSectionHeader.background` | `--sidebar-section-header-background` | `[data-sidebar="group-label"]` background |
| `sideBarSectionHeader.foreground` | `--sidebar-section-header-foreground` | `[data-sidebar="group-label"]` colour |
| `sideBarSectionHeader.border` | `--sidebar-section-header-border` | `[data-sidebar="group-label"]` bottom border |
| `list.activeSelectionBackground` | `--list-active-selection-background` | sidebar menu-button `[data-active]` background |
| `list.activeSelectionForeground` | `--list-active-selection-foreground` | sidebar menu-button `[data-active]` colour |
| `list.inactiveSelectionBackground` | `--list-inactive-selection-background` | sidebar menu-button hover/active background |
| `list.focusBackground` | `--list-focus-background` | sidebar menu-button `:focus-visible` background |
| `input.background` | `--input-background` | `[data-slot="input"]` background |
| `input.placeholderForeground` | `--input-placeholder-foreground` | `[data-slot="input"]::placeholder` colour |
| `selection.background` | `--selection-background` | `::selection` background |
| `errorForeground` | `--error-foreground` | `[aria-invalid="true"]` colour |

Dark Modern values (VS Code profile, dark layer): scrollbar hover
`#646464b3`, active `#bfbfbf66`; tabs background `#181818`, border
`#2b2b2b`; panel title active `#cccccc`, inactive `#9d9d9d`, active
border `#0078d4`; section header background `#181818`, foreground
`#cccccc`, border `#2b2b2b`; list active selection `#04395e` /
`#ffffff`, inactive `#37373d`, focus `#04395e`; input background
`#313131`, placeholder `#989898`; selection `#264f78`; error
`#f85149`.

Each new var is registered in `packages/client/src/lib/theme-registry.ts` (ThemeEditor
metadata) with stock dark/light defaults aliasing the replaced var, and
declared in `packages/client/src/index.css` dark + light blocks.

## Verification

`.dev/tests/unit/vscode-color-keys.test.ts` extended: every batch-2 key maps
to its dedicated var, the profile sets the exact Dark Modern hex, every
mapped var is declared in `index.css`, and a theme-import fixture using
batch-2 keys converts onto the dedicated vars. Biome error-level clean
on touched files; bun-build syntax check. Parity 313 → 331 checked /
321 open (18 boxes).
