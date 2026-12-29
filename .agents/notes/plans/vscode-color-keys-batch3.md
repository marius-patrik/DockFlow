# VS Code theme colour keys (§29 batch 3)

Contract: §29 keys that batches 1–2 left open because they only resolved
through a shared var whose value is not the exact Dark Modern hex get
dedicated general theme vars, real consumers, a `VSCODE_COLOR_MAP` entry
pointing at the dedicated var, and the exact Dark Modern value in the
VS Code profile colour layer. No profile branches, no new dependencies.
Stock defaults alias the vars they replace, so every other profile keeps
its current look.

## Keys (key → dedicated var → consumer)

| Key | Var | Consumer |
|---|---|---|
| `list.highlightForeground` | `--list-highlight-foreground` | type-ahead match mark outline |
| `button.hoverBackground` | `--button-hover-background` | default button hover |
| `menu.selectionBackground` | `--menu-selection-background` | highlighted menu items |
| `quickInputList.focusBackground` | `--quick-input-list-focus-background` | selected command-palette item |
| `notificationCenterHeader.background` | `--notification-center-header-background` | notifications centre label |
| `breadcrumb.foreground` | `--breadcrumb-foreground` | editor breadcrumb segments |
| `breadcrumb.focusForeground` | `--breadcrumb-focus-foreground` | current/hovered breadcrumb segment |
| `tree.indentGuidesStroke` | `--tree-indent-guides-stroke` | Explorer indent guides |
| `gitDecoration.modifiedResourceForeground` | `--git-decoration-modified-foreground` | Explorer modified name + badge |
| `gitDecoration.deletedResourceForeground` | `--git-decoration-deleted-foreground` | Explorer deleted name + badge |
| `gitDecoration.untrackedResourceForeground` | `--git-decoration-untracked-foreground` | Explorer untracked name + badge |
| `gitDecoration.ignoredResourceForeground` | `--git-decoration-ignored-foreground` | Explorer ignored name + badge |
| `gitDecoration.conflictingResourceForeground` | `--git-decoration-conflicting-foreground` | Explorer conflicting name + badge |
| `gitDecoration.addedResourceForeground` | `--git-decoration-added-foreground` | Explorer added name + badge |

Dark Modern values (VS Code profile, dark layer): list highlight
`#2aaaff`; button hover `#026ec1`; menu selection and quick-input focus
`#04395e`; notification centre header `#303031`; breadcrumb `#cccccc`,
focus `#e8e8e8`; tree indent guides `#585858`; git modified `#e2c08d`,
deleted `#c74e39`, untracked `#73c991`, ignored `#8c8c8c`, conflicting
`#e4676b`, added `#81b88b`.

Explorer decoration letters map to the same vars (M/A/D/U/ignored/
conflict), replacing the hardcoded emerald/amber utility colours.
Each new var is registered in `packages/client/src/lib/theme-registry.ts` with stock
dark/light defaults aliasing the replaced var, and declared in
`packages/client/src/index.css` dark + light blocks.

## Verification

`.dev/tests/unit/vscode-color-keys.test.ts` extended: every batch-3 key maps
to its dedicated var, the profile sets the exact Dark Modern hex, every
mapped var is declared in `index.css`, and a theme-import fixture using
batch-3 keys converts onto the dedicated vars. Biome error-level clean
on touched files; bun-build syntax check. Parity 331 → 345 checked /
306 open (14 boxes).
